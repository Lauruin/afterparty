import { describe, expect, it } from 'vitest'
import { createSpeechQueue, type SpeechEngine, type SpeechJob } from './queue.ts'

const job = (text: string): SpeechJob => ({ text, lang: 'en', volume: 1 })

/** Engine whose utterances end when the test says so; records overlap. */
function fakeEngine() {
  const log: string[] = []
  const ends = new Map<string, (err?: Error) => void>()
  let active = 0
  let maxActive = 0
  const engine: SpeechEngine = {
    speak(j, signal) {
      return new Promise<void>((resolve, reject) => {
        active++
        maxActive = Math.max(maxActive, active)
        log.push(`start ${j.text}`)
        const end = (err?: Error) => {
          active--
          log.push(`end ${j.text}`)
          if (err) reject(err)
          else resolve()
        }
        ends.set(j.text, end)
        signal.addEventListener('abort', () => end(), { once: true })
      })
    },
  }
  return { engine, log, ends, maxActive: () => maxActive }
}

const tick = () => new Promise((r) => setTimeout(r, 0))

describe('speech queue', () => {
  it('plays jobs one after another without overlap', async () => {
    const f = fakeEngine()
    const q = createSpeechQueue(f.engine)
    const a = q.enqueue(job('a'))
    const b = q.enqueue(job('b'))
    await tick()
    expect(f.log).toEqual(['start a'])
    f.ends.get('a')?.()
    expect(await a).toEqual({ status: 'done' })
    await tick()
    f.ends.get('b')?.()
    expect(await b).toEqual({ status: 'done' })
    expect(f.maxActive()).toBe(1)
    expect(q.size()).toBe(0)
  })

  it('stop aborts the current job and drops the queued ones', async () => {
    const f = fakeEngine()
    const q = createSpeechQueue(f.engine)
    const a = q.enqueue(job('a'))
    const b = q.enqueue(job('b'))
    await tick()
    q.stop()
    expect(await a).toEqual({ status: 'stopped' })
    expect(await b).toEqual({ status: 'stopped' })
    await tick()
    expect(f.log).toEqual(['start a', 'end a'])
    expect(q.size()).toBe(0)
  })

  it('can start a new job right after stop', async () => {
    const f = fakeEngine()
    const q = createSpeechQueue(f.engine)
    void q.enqueue(job('a'))
    await tick()
    q.stop()
    const c = q.enqueue(job('c'))
    await tick()
    expect(f.log).toContain('start c')
    f.ends.get('c')?.()
    expect(await c).toEqual({ status: 'done' })
    expect(f.maxActive()).toBe(1)
  })

  it('reports a failed job and continues with the next', async () => {
    const f = fakeEngine()
    const q = createSpeechQueue(f.engine)
    const a = q.enqueue(job('a'))
    const b = q.enqueue(job('b'))
    await tick()
    const err = new Error('boom')
    f.ends.get('a')?.(err)
    expect(await a).toEqual({ status: 'failed', error: err })
    await tick()
    f.ends.get('b')?.()
    expect(await b).toEqual({ status: 'done' })
  })

  it('survives an engine that throws synchronously', async () => {
    const q = createSpeechQueue({
      speak() {
        throw new Error('sync')
      },
    })
    expect((await q.enqueue(job('a'))).status).toBe('failed')
  })

  it('does not add the same text twice (playing or waiting)', async () => {
    const f = fakeEngine()
    const q = createSpeechQueue(f.engine)
    void q.enqueue(job('a'))
    void q.enqueue(job('b'))
    await tick()
    expect(await q.enqueue(job('a'))).toEqual({ status: 'done' })
    expect(await q.enqueue(job('b'))).toEqual({ status: 'done' })
    expect(q.size()).toBe(2)
  })

  it('bounds the backlog by dropping the oldest waiting job', async () => {
    const f = fakeEngine()
    const q = createSpeechQueue(f.engine, 2)
    void q.enqueue(job('a'))
    const b = q.enqueue(job('b'))
    void q.enqueue(job('c'))
    void q.enqueue(job('d'))
    expect(await b).toEqual({ status: 'stopped' })
    expect(q.size()).toBe(3)
  })
})
