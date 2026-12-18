import { randomBytes } from 'node:crypto'
import type { PackRuntime } from '@afterparty/pack-schema'
import { matchMaker } from '@colyseus/core'
import type { SessionSetup } from './messages.ts'

export const GAME_ROOM = 'game'

export interface SessionTicket {
  pack: PackRuntime
  setup: SessionSetup
}

/**
 * One-time tickets for room creation. `POST /api/sessions` stores the loaded pack under a random
 * ticket and passes only the ticket to `matchMaker.createRoom`; `GameRoom.onCreate` takes it.
 * Rooms created any other way (e.g. a client calling `/matchmake/create/game`) have no ticket
 * and fail in `onCreate`.
 */
export class SessionTickets {
  private readonly tickets = new Map<string, SessionTicket>()

  issue(ticket: SessionTicket): string {
    const id = randomBytes(18).toString('base64url')
    this.tickets.set(id, ticket)
    return id
  }

  take(id: unknown): SessionTicket | undefined {
    if (typeof id !== 'string') return undefined
    const t = this.tickets.get(id)
    this.tickets.delete(id)
    return t
  }
}

export interface CreatedSession {
  code: string
  hostSecret: string
}

interface HasHostSecret {
  readonly hostSecretForCreator: string
}

/** Creates a GameRoom for a pack; returns its code and host secret. */
export async function createSession(
  tickets: SessionTickets,
  pack: PackRuntime,
  setup: SessionSetup,
): Promise<CreatedSession> {
  const ticket = tickets.issue({ pack, setup })
  try {
    const listing = await matchMaker.createRoom(GAME_ROOM, { ticket })
    const room = matchMaker.getLocalRoomById(listing.roomId) as unknown as HasHostSecret | undefined
    if (!room) throw new Error('room was created on another process')
    return { code: listing.roomId, hostSecret: room.hostSecretForCreator }
  } finally {
    tickets.take(ticket)
  }
}
