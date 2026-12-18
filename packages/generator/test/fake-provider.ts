import type {
  CompletionRequest,
  CompletionResult,
  Provider,
  ProviderId,
} from '../src/provider/types.ts'

export type Reply = string | object | ((req: CompletionRequest) => string | object)

/**
 * A scripted provider: replies are queued per schema name (`concept_plan`, `quiz_items`,
 * `review_findings`); when a queue is empty the default for that name answers. Every request
 * is recorded for assertions.
 */
export class FakeProvider implements Provider {
  readonly id: ProviderId = 'anthropic'
  readonly model = 'fake-model'
  readonly requests: CompletionRequest[] = []
  private readonly queues = new Map<string, Reply[]>()
  constructor(private readonly defaults: Record<string, Reply> = {}) {}

  queue(schemaName: string, ...replies: Reply[]): this {
    this.queues.set(schemaName, [...(this.queues.get(schemaName) ?? []), ...replies])
    return this
  }

  /** Requests of one step, e.g. all draft and repair calls (`quiz_items`). */
  calls(schemaName: string): CompletionRequest[] {
    return this.requests.filter((r) => r.schemaName === schemaName)
  }

  async complete(req: CompletionRequest): Promise<CompletionResult> {
    req.signal?.throwIfAborted()
    this.requests.push(req)
    const reply = this.queues.get(req.schemaName)?.shift() ?? this.defaults[req.schemaName]
    if (reply === undefined) throw new Error(`no scripted reply for ${req.schemaName}`)
    const value = typeof reply === 'function' ? reply(req) : reply
    return {
      text: typeof value === 'string' ? value : JSON.stringify(value),
      usage: { inputTokens: 100, outputTokens: 10, cacheReadTokens: 0 },
      model: this.model,
      truncated: false,
    }
  }
}

/** All text parts of a request, joined. */
export function userText(req: CompletionRequest): string {
  return req.user
    .filter((p) => p.type === 'text')
    .map((p) => (p.type === 'text' ? p.text : ''))
    .join('\n')
}

/** Slide numbers of the "=== Slide N ===" headers in a request. */
export function slidesIn(req: CompletionRequest): number[] {
  return [...userText(req).matchAll(/=== Slide (\d+) ===/g)].map((m) => Number(m[1]))
}
