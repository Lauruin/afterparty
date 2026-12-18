const KEY_PATTERNS: RegExp[] = [
  /sk-[A-Za-z0-9_-]{8,}/g,
  /Bearer\s+[^\s"']+/gi,
  /x-api-key["']?\s*[:=]\s*["']?[^\s"',}]+/gi,
]

/**
 * Removes API keys from text that may reach logs, errors or the UI: the given secrets
 * verbatim plus anything that looks like a key or an auth header.
 */
export function scrubSecrets(text: string, secrets: readonly (string | undefined)[] = []): string {
  let out = text
  for (const s of secrets) {
    if (s && s.length >= 8) out = out.split(s).join('[redacted]')
  }
  for (const re of KEY_PATTERNS) out = out.replace(re, '[redacted]')
  return out
}
