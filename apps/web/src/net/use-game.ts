import { type ClockSample, estimateOffset } from '@afterparty/engine'
import { useApplyTheme } from '@afterparty/theme'
import { Client, type Room } from '@colyseus/sdk'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSessionSprites } from '../sprites/use-session-sprites.ts'
import { type GameSnapshot, toSnapshot } from './snapshot.ts'

export type JoinOptions =
  | { role: 'host'; hostSecret: string }
  | { role: 'remote'; hostSecret: string }
  | { role: 'player'; name: string; playerToken: string; accountToken?: string }

export type ConnectionStatus = 'connecting' | 'connected' | 'reconnecting' | 'error' | 'kicked'

export interface PrivateMessage {
  modeId: string
  modePhase: string
  data: unknown
}

export interface Toast {
  id: number
  key: string
  params: Record<string, string | number>
}

export interface GameConnection {
  status: ConnectionStatus
  /** Server error message when joining failed (e.g. "room locked"). */
  error: string | null
  snapshot: GameSnapshot | null
  priv: PrivateMessage | null
  /** Player id of this phone (null for the host). */
  playerId: string | null
  send: (type: string, data?: unknown) => void
  serverNow: () => number
  onHostMessage: (fn: (type: string, data: unknown) => void) => () => void
  toasts: Toast[]
  /** Recent connection events (newest last) for the "show logs" panel on loading screens. */
  logs: LogLine[]
}

export interface LogLine {
  at: number
  text: string
}

/** A join that has not finished after this long is abandoned and retried. */
const JOIN_TIMEOUT_MS = 8000
const MAX_LOG_LINES = 60

/** Module-level connection log, so it survives remounts and can be copied into reports. */
const connectionLog: LogLine[] = []
const logListeners = new Set<() => void>()
export function logConnection(text: string): void {
  connectionLog.push({ at: Date.now(), text })
  if (connectionLog.length > MAX_LOG_LINES) connectionLog.shift()
  for (const fn of logListeners) fn()
}
export function connectionLogLines(): LogLine[] {
  return [...connectionLog]
}

function endpoint(): string {
  return `${window.location.protocol}//${window.location.host}`
}

const RETRY_MS = [500, 1000, 2000, 4000, 5000]

/**
 * Joins the room `code` and keeps a React copy of the synced state (architecture §3–§5):
 * clock sync via ping/pong, private and host messages, toasts, and rejoin after a lost
 * connection (the SDK reconnects short drops itself; after a full leave we join again with the
 * same player token, which restores the player).
 */
export function useGame(code: string, options: JoinOptions | null): GameConnection {
  const [status, setStatus] = useState<ConnectionStatus>('connecting')
  const [error, setError] = useState<string | null>(null)
  const [snapshot, setSnapshot] = useState<GameSnapshot | null>(null)
  const [priv, setPriv] = useState<PrivateMessage | null>(null)
  const [playerId, setPlayerId] = useState<string | null>(null)
  const [toasts, setToasts] = useState<Toast[]>([])
  const [logs, setLogs] = useState<LogLine[]>(connectionLogLines)
  // The session sprite pack named in room state (host, remote and phones; also after a late join or reconnect).
  useSessionSprites(snapshot?.spritePack)
  // The session's theme on host, phones and remote (T7.17); the default until state arrives.
  useApplyTheme(snapshot?.theme)
  useEffect(() => {
    const fn = () => setLogs(connectionLogLines())
    logListeners.add(fn)
    return () => {
      logListeners.delete(fn)
    }
  }, [])
  const roomRef = useRef<Room | null>(null)
  const offsetRef = useRef(0)
  const hostListeners = useRef(new Set<(type: string, data: unknown) => void>())
  const optionsKey = options ? JSON.stringify(options) : ''

  useEffect(() => {
    if (!optionsKey) return
    const opts = JSON.parse(optionsKey) as JoinOptions
    const client = new Client(endpoint())
    let disposed = false
    let attempt = 0
    let retryTimer: ReturnType<typeof setTimeout> | null = null
    let pingTimer: ReturnType<typeof setInterval> | null = null
    const samples: ClockSample[] = []
    let toastId = 0

    const ping = () => roomRef.current?.send('ping', { t: Date.now() })

    let attemptId = 0
    const connect = async () => {
      const myAttempt = ++attemptId
      logConnection(`join ${code} as ${opts.role} (attempt ${attempt + 1}) → ${endpoint()}`)
      let timeout: ReturnType<typeof setTimeout> | null = null
      try {
        const joining = client.joinById(code, opts)
        const timedOut = new Promise<never>((_, reject) => {
          timeout = setTimeout(
            () => reject(new Error(`join timed out after ${JOIN_TIMEOUT_MS / 1000} s`)),
            JOIN_TIMEOUT_MS,
          )
        })
        // A join that finishes after its timeout is left again, so it cannot leak a seat.
        joining.then(
          (late) => {
            if (myAttempt !== attemptId || disposed) void late.leave(true)
          },
          () => {},
        )
        const room = await Promise.race([joining, timedOut])
        if (timeout) clearTimeout(timeout)
        if (disposed || myAttempt !== attemptId) {
          void room.leave(true)
          return
        }
        logConnection(`joined room ${room.roomId}, waiting for state`)
        roomRef.current = room
        attempt = 0
        setError(null)
        setStatus('connected')
        let gotState = false
        room.onStateChange((s) => {
          if (!gotState) {
            gotState = true
            logConnection('first state received')
          }
          setSnapshot(toSnapshot((s as { toJSON(): unknown }).toJSON()))
        })
        room.onMessage('pong', (m: { t: number; serverNow: number }) => {
          samples.push({ sentAt: m.t, receivedAt: Date.now(), serverNow: m.serverNow })
          if (samples.length > 12) samples.shift()
          offsetRef.current = estimateOffset(samples)
        })
        room.onMessage('private', (m: PrivateMessage) => setPriv(m))
        room.onMessage('welcome', (m: { playerId: string }) => setPlayerId(m.playerId))
        room.onMessage('host', (m: { type: string; data: unknown }) => {
          for (const fn of hostListeners.current) fn(m.type, m.data)
        })
        room.onMessage('toast', (m: { key: string; params?: Record<string, string | number> }) => {
          const id = ++toastId
          setToasts((ts) => [...ts.slice(-2), { id, key: m.key, params: m.params ?? {} }])
          setTimeout(() => setToasts((ts) => ts.filter((x) => x.id !== id)), 4000)
        })
        room.onMessage('kicked', () => {
          disposed = true
          setStatus('kicked')
        })
        room.onDrop((dropCode) => {
          logConnection(`connection dropped (code ${String(dropCode)}), SDK reconnects`)
          setStatus('reconnecting')
        })
        room.onReconnect(() => {
          logConnection('reconnected')
          setStatus('connected')
        })
        room.onError((errCode, message) => logConnection(`room error ${errCode}: ${message ?? ''}`))
        let abandoned = false
        room.onLeave((closeCode) => {
          logConnection(`left room (code ${closeCode})`)
          if (disposed || abandoned) return
          roomRef.current = null
          if (closeCode === 1000) {
            setStatus('error')
            setError('left')
            return
          }
          setStatus('reconnecting')
          retry()
        })
        // Joined but no state: treat as a stuck connection and join again.
        setTimeout(() => {
          if (gotState || disposed || roomRef.current !== room) return
          logConnection(`no state ${JOIN_TIMEOUT_MS / 1000} s after join, rejoining`)
          abandoned = true
          roomRef.current = null
          void room.leave(true)
          retry()
        }, JOIN_TIMEOUT_MS)
        // Clock sync: 5 pings 200 ms apart, then every 30 s (architecture §7.1).
        for (let i = 0; i < 5; i++) setTimeout(ping, i * 200)
        pingTimer = setInterval(ping, 30_000)
      } catch (err) {
        if (timeout) clearTimeout(timeout)
        if (disposed || myAttempt !== attemptId) return
        const message = err instanceof Error ? err.message : String(err)
        logConnection(`join failed: ${message}`)
        // Auth errors are final; network errors are retried.
        if (/locked|kicked|invalid|not found|expired/i.test(message)) {
          setStatus(message.includes('kicked') ? 'kicked' : 'error')
          setError(message)
          return
        }
        setStatus('reconnecting')
        retry()
      }
    }

    const retry = () => {
      if (disposed || retryTimer) return
      const delay = RETRY_MS[Math.min(attempt, RETRY_MS.length - 1)] ?? 5000
      attempt++
      logConnection(`retry in ${delay} ms`)
      retryTimer = setTimeout(() => {
        retryTimer = null
        void connect()
      }, delay)
    }

    const onVisible = () => {
      if (document.visibilityState === 'visible' && !roomRef.current && !disposed) {
        if (retryTimer) {
          clearTimeout(retryTimer)
          retryTimer = null
        }
        void connect()
      }
    }
    document.addEventListener('visibilitychange', onVisible)
    setStatus('connecting')
    void connect()

    return () => {
      disposed = true
      document.removeEventListener('visibilitychange', onVisible)
      if (retryTimer) clearTimeout(retryTimer)
      if (pingTimer) clearInterval(pingTimer)
      const room = roomRef.current
      roomRef.current = null
      if (room) void room.leave(true)
    }
  }, [code, optionsKey])

  const send = useCallback((type: string, data: unknown = {}) => {
    roomRef.current?.send(type, data)
  }, [])
  const serverNow = useCallback(() => Date.now() + offsetRef.current, [])
  const onHostMessage = useCallback((fn: (type: string, data: unknown) => void) => {
    hostListeners.current.add(fn)
    return () => {
      hostListeners.current.delete(fn)
    }
  }, [])

  return useMemo(
    () => ({
      status,
      error,
      snapshot,
      priv,
      playerId,
      send,
      serverNow,
      onHostMessage,
      toasts,
      logs,
    }),
    [status, error, snapshot, priv, playerId, send, serverNow, onHostMessage, toasts, logs],
  )
}
