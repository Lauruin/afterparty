/**
 * Model presets of the local model manager (T7.10, D53, D80). The client only ever sends a
 * preset id; repos and file names come from here. Exact sizes and sha256 come from the Hugging
 * Face API at download time (lfs oid of the file at the pinned or resolved revision).
 */

export type PresetRole = 'default' | 'lowRam' | 'compare'

/** German quality: from the German-deck benchmark D53 asks for; none has been run yet. */
export type GermanRating = 'good' | 'ok' | 'weak' | 'notRated'

export type ModelPreset = {
  id: string
  name: string
  role: PresetRole
  /** Hugging Face repo (`owner/name`). */
  repo: string
  /**
   * Commit to download from. null = resolve `main` once at the first download and pin that
   * commit in the model's manifest (the build sandbox could not reach the Hub, see D80).
   */
  revision: string | null
  /** Quantised language model (Q4_K_M) and the matching vision projector. */
  gguf: string
  mmproj: string
  /** Approximate download size of both files (bytes), from the repo's file list. */
  approxBytes: number
  /** RAM (or VRAM) llama-server needs with a 16k context, rounded up (bytes). */
  ramBytes: number
  german: GermanRating
  /** D53: Apache-2.0 only. */
  license: 'Apache-2.0'
}

const GB = 1024 ** 3
const MB = 1024 ** 2

export const PRESETS: readonly ModelPreset[] = [
  {
    id: 'qwen3-vl-8b',
    name: 'Qwen3-VL 8B Instruct',
    role: 'default',
    repo: 'Qwen/Qwen3-VL-8B-Instruct-GGUF',
    revision: null,
    gguf: 'Qwen3VL-8B-Instruct-Q4_K_M.gguf',
    mmproj: 'mmproj-Qwen3VL-8B-Instruct-Q8_0.gguf',
    approxBytes: Math.round(5.03 * GB + 752 * MB),
    ramBytes: 8 * GB,
    german: 'notRated',
    license: 'Apache-2.0',
  },
  {
    id: 'qwen3-vl-4b',
    name: 'Qwen3-VL 4B Instruct',
    role: 'lowRam',
    repo: 'Qwen/Qwen3-VL-4B-Instruct-GGUF',
    revision: null,
    gguf: 'Qwen3VL-4B-Instruct-Q4_K_M.gguf',
    mmproj: 'mmproj-Qwen3VL-4B-Instruct-Q8_0.gguf',
    approxBytes: Math.round(2.5 * GB + 454 * MB),
    ramBytes: 5 * GB,
    german: 'notRated',
    license: 'Apache-2.0',
  },
  {
    id: 'ministral-3-3b',
    name: 'Ministral 3 3B Instruct',
    role: 'lowRam',
    repo: 'unsloth/Ministral-3-3B-Instruct-2512-GGUF',
    revision: null,
    gguf: 'Ministral-3-3B-Instruct-2512-Q4_K_M.gguf',
    mmproj: 'mmproj-F16.gguf',
    approxBytes: Math.round(2.15 * GB + 840 * MB),
    ramBytes: 5 * GB,
    german: 'notRated',
    license: 'Apache-2.0',
  },
  {
    id: 'gemma-4-12b',
    name: 'Gemma 4 12B IT',
    role: 'compare',
    repo: 'unsloth/gemma-4-12b-it-GGUF',
    revision: null,
    gguf: 'gemma-4-12b-it-Q4_K_M.gguf',
    mmproj: 'mmproj-F16.gguf',
    approxBytes: Math.round(7.12 * GB + 200 * MB),
    ramBytes: 11 * GB,
    german: 'notRated',
    license: 'Apache-2.0',
  },
]

export const PRESET_IDS = PRESETS.map((p) => p.id) as [string, ...string[]]

export function presetById(id: string): ModelPreset | undefined {
  return PRESETS.find((p) => p.id === id)
}
