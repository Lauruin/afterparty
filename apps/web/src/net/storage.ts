/** localStorage helpers that never throw (private mode, disabled storage). */
export function load(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

export function save(key: string, value: string): void {
  try {
    localStorage.setItem(key, value)
  } catch {
    // ignore
  }
}

const NAME_KEY = 'afterparty.name'

/**
 * Optional `?slot=N` on /play/… gives a browser tab its own player identity, so several test
 * players can share one browser (normally a tab rejoins as the same player).
 */
export function playSlot(): string {
  if (typeof window === 'undefined') return ''
  const v = new URLSearchParams(window.location.search).get('slot') ?? ''
  return /^[A-Za-z0-9]{1,8}$/.test(v) ? v : ''
}

function slotted(key: string): string {
  const slot = playSlot()
  return slot ? `${key}.${slot}` : key
}

export function loadName(): string {
  return load(slotted(NAME_KEY)) ?? ''
}

export function saveName(name: string): void {
  save(slotted(NAME_KEY), name)
}

/** Player token per room code (architecture §3): a rejoin with it restores the same player. */
export function playerToken(code: string): string {
  const key = slotted(`afterparty.token.${code}`)
  const existing = load(key)
  if (existing && /^[A-Za-z0-9_-]{16,64}$/.test(existing)) return existing
  const token =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`
  save(key, token)
  return token
}

export function hostSecretFor(code: string): string | null {
  return load(`afterparty.host.${code}`)
}

export function saveHostSecret(code: string, secret: string): void {
  save(`afterparty.host.${code}`, secret)
}
