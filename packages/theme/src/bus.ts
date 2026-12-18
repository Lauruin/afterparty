/** Tiny typed event bus (React ↔ Phaser scene communication, T2.1). */
export interface Bus<E extends Record<string, unknown>> {
  on<K extends keyof E>(type: K, fn: (payload: E[K]) => void): () => void
  emit<K extends keyof E>(type: K, payload: E[K]): void
  /** Last payload per type, so a scene that starts late can catch up. */
  last<K extends keyof E>(type: K): E[K] | undefined
}

export function createBus<E extends Record<string, unknown>>(): Bus<E> {
  const handlers = new Map<keyof E, Set<(p: never) => void>>()
  const lastValues = new Map<keyof E, unknown>()
  return {
    on(type, fn) {
      let set = handlers.get(type)
      if (!set) {
        set = new Set()
        handlers.set(type, set)
      }
      set.add(fn as (p: never) => void)
      return () => set.delete(fn as (p: never) => void)
    },
    emit(type, payload) {
      lastValues.set(type, payload)
      for (const fn of handlers.get(type) ?? []) (fn as (p: typeof payload) => void)(payload)
    },
    last(type) {
      return lastValues.get(type) as E[typeof type] | undefined
    },
  }
}
