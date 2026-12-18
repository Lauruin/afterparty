import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * The prompt text is not forked: it is read at runtime from the same markdown the Claude Code
 * playbooks use (docs/question-writing-guide.md and the generate-pack / review-pack skills).
 */
export const REPO_ROOT = resolve(fileURLToPath(import.meta.url), '../../../../..')

export const SOURCE_FILES = {
  guide: 'docs/question-writing-guide.md',
  generateSkill: '.claude/skills/generate-pack/SKILL.md',
  reviewSkill: '.claude/skills/review-pack/SKILL.md',
} as const

export type PromptSources = { guide: string; generateSkill: string; reviewSkill: string }

export function readPromptSources(root = REPO_ROOT): PromptSources {
  const read = (rel: string) => readFileSync(join(root, rel), 'utf8')
  return {
    guide: read(SOURCE_FILES.guide),
    generateSkill: read(SOURCE_FILES.generateSkill),
    reviewSkill: read(SOURCE_FILES.reviewSkill),
  }
}

/** `guideVersion` from the guide's first heading, e.g. "# Question writing guide (guideVersion: 1)". */
export function guideVersion(guide: string): number {
  const m = /guideVersion:\s*(\d+)/.exec(guide)
  if (!m) throw new Error(`${SOURCE_FILES.guide}: no "guideVersion: N" in the title`)
  return Number(m[1])
}

/**
 * The body of the markdown section whose heading text is `title` (any level), up to the next
 * heading of the same or a higher level (headings inside code fences do not count). Throws when missing, so a renamed heading fails loudly
 * in tests instead of silently shrinking the prompt.
 */
export function markdownSection(md: string, title: string): string {
  const lines = md.split('\n')
  let level = 0
  let start = -1
  let fenced = false
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] as string
    if (/^\s*(```|~~~)/.test(line)) fenced = !fenced
    const m = fenced ? null : /^(#{1,6})\s+(.*?)\s*$/.exec(line)
    if (!m) continue
    const depth = (m[1] as string).length
    if (start < 0) {
      if (m[2] === title) {
        level = depth
        start = i + 1
      }
    } else if (depth <= level) {
      return lines.slice(start, i).join('\n').trim()
    }
  }
  if (start < 0) throw new Error(`markdown section "${title}" not found`)
  return lines.slice(start).join('\n').trim()
}

/** Removes the YAML front matter of a skill file. */
export function stripFrontMatter(md: string): string {
  return md.replace(/^---\n[\s\S]*?\n---\n/, '')
}
