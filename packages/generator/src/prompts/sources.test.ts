import { describe, expect, it } from 'vitest'
import { generatorSystem, reviewerSystem } from './build.ts'
import { guideVersion, markdownSection, readPromptSources, stripFrontMatter } from './sources.ts'

const MD = `# Title

## A

text a

\`\`\`markdown
# not a heading
\`\`\`

### A.1

sub

## B

text b
`

describe('markdownSection', () => {
  it('returns a section with its subsections, ignoring headings in code fences', () => {
    const a = markdownSection(MD, 'A')
    expect(a).toContain('# not a heading')
    expect(a).toContain('sub')
    expect(a).not.toContain('text b')
    expect(markdownSection(MD, 'B')).toBe('text b')
  })

  it('throws for a missing heading', () => {
    expect(() => markdownSection(MD, 'C')).toThrow(/not found/)
  })

  it('strips front matter and reads the guide version', () => {
    expect(stripFrontMatter('---\nname: x\n---\n# Body')).toBe('# Body')
    expect(guideVersion('# Guide (guideVersion: 7)')).toBe(7)
    expect(() => guideVersion('# Guide')).toThrow()
  })
})

describe('the real prompt sources', () => {
  // Fails when a heading the generator relies on is renamed in the guide or a skill.
  const src = readPromptSources()

  it('build both system prompts from the shared markdown', () => {
    const gen = generatorSystem(src)
    expect(gen).toContain('Only the deck is truth')
    expect(gen).toContain('copy text **exactly**')
    expect(gen).toContain("Don't invent facts")
    const rev = reviewerSystem(src)
    expect(rev).toContain('try hard to argue for each distractor')
    expect(rev).toContain('**Uniqueness:**')
    expect(rev).toContain('`critical`')
    expect(guideVersion(src.guide)).toBeGreaterThanOrEqual(1)
  })
})
