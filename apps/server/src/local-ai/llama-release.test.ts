import { describe, expect, it } from 'vitest'
import {
  LLAMA_CPP_TAG,
  llamaServerFile,
  recommendedVariant,
  releaseAsset,
  variantsFor,
} from './llama-release.ts'

describe('llama.cpp release assets', () => {
  it('offers the builds published for each platform', () => {
    expect(variantsFor('linux', 'x64')).toEqual(['cpu', 'vulkan'])
    expect(variantsFor('darwin', 'arm64')).toEqual(['metal'])
    expect(variantsFor('win32', 'x64')).toEqual(['cpu', 'vulkan'])
    expect(variantsFor('darwin', 'x64')).toEqual([])
    expect(variantsFor('freebsd', 'x64')).toEqual([])
  })

  it('names the asset of the pinned tag', () => {
    expect(releaseAsset('linux', 'x64', 'vulkan')).toEqual({
      name: `llama-${LLAMA_CPP_TAG}-bin-ubuntu-vulkan-x64.tar.gz`,
      kind: 'tar.gz',
    })
    expect(releaseAsset('win32', 'x64', 'cpu', 'b1')).toEqual({
      name: 'llama-b1-bin-win-cpu-x64.zip',
      kind: 'zip',
    })
    expect(releaseAsset('darwin', 'arm64', 'vulkan')).toBeNull()
  })

  it('preselects the detected accelerator when it is offered', () => {
    expect(recommendedVariant('linux', 'x64', 'vulkan')).toBe('vulkan')
    expect(recommendedVariant('darwin', 'arm64', 'metal')).toBe('metal')
    expect(recommendedVariant('linux', 'arm64', 'metal')).toBe('cpu')
    expect(recommendedVariant('darwin', 'x64', 'cpu')).toBeNull()
    expect(llamaServerFile('win32')).toBe('llama-server.exe')
    expect(llamaServerFile('linux')).toBe('llama-server')
  })
})
