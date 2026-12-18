import type { EngineForm, EngineView, ProbeResult } from './engines.ts'
import { saveBody, testBody } from './engines.ts'
import { call } from './generation-api.ts'

const json = (body: unknown): RequestInit => ({
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
})

/** `/api/engines*` (T7.14, D93). Keys go out with a save or a test; nothing returns them. */
export const enginesApi = {
  list: async () => (await call<{ engines: EngineView[] }>('/api/engines')).engines,
  save: (form: EngineForm) =>
    call<{ engine: EngineView; engines: EngineView[] }>('/api/engines', json(saveBody(form))),
  test: (form: EngineForm) => call<ProbeResult>('/api/engines/test', json(testBody(form))),
  remove: async (id: string) =>
    (
      await call<{ engines: EngineView[] }>(`/api/engines/${encodeURIComponent(id)}/delete`, {
        method: 'POST',
      })
    ).engines,
}
