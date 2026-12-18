/** Hosted model providers of Options > AI models (online via API). Pure data, no model defaults. */

export type OnlinePresetId =
  'anthropic' | 'openai' | 'openrouter' | 'gemini' | 'mistral' | 'groq' | 'custom'

export type OnlinePreset = {
  id: OnlinePresetId
  /** Anthropic has its own request format; every other preset speaks the OpenAI chat format. */
  choice: 'anthropic' | 'openai'
  /** Base URL (editable); empty for Anthropic (fixed by the server) and for the free "custom" one. */
  url: string
}

export const ONLINE_PRESETS: readonly OnlinePreset[] = [
  { id: 'anthropic', choice: 'anthropic', url: '' },
  { id: 'openai', choice: 'openai', url: 'https://api.openai.com/v1' },
  { id: 'openrouter', choice: 'openai', url: 'https://openrouter.ai/api/v1' },
  {
    id: 'gemini',
    choice: 'openai',
    url: 'https://generativelanguage.googleapis.com/v1beta/openai',
  },
  { id: 'mistral', choice: 'openai', url: 'https://api.mistral.ai/v1' },
  { id: 'groq', choice: 'openai', url: 'https://api.groq.com/openai/v1' },
  { id: 'custom', choice: 'openai', url: '' },
]

export function presetById(id: OnlinePresetId): OnlinePreset {
  return ONLINE_PRESETS.find((p) => p.id === id) ?? (ONLINE_PRESETS[0] as OnlinePreset)
}

const norm = (u: string) => u.trim().replace(/\/+$/, '').toLowerCase()

/** The preset a saved base URL belongs to; unknown addresses are "custom". */
export function presetForUrl(url: string): OnlinePresetId {
  const n = norm(url)
  return ONLINE_PRESETS.find((p) => p.url !== '' && norm(p.url) === n)?.id ?? 'custom'
}

/** Which preset a saved setting shows first: the one in use, else Anthropic. */
export function initialPreset(s: { choice: string; customUrl: string }): OnlinePresetId {
  if (s.choice === 'openai') return presetForUrl(s.customUrl)
  return 'anthropic'
}

/** Anthropic keys start with `sk-ant-`; a soft format hint only (never blocks saving). */
export const looksLikeAnthropicKey = (key: string) => key.trim().startsWith('sk-ant-')
