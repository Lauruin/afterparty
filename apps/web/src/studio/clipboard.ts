type ClipboardLike = { writeText(text: string): Promise<void> }

/** The bits of `document` the fallback needs, so tests can fake them. */
export type DocLike = {
  body: { append(node: never): void }
  createElement(tag: 'textarea'): {
    value: string
    readOnly: boolean
    style: Record<string, string>
    setAttribute(name: string, value: string): void
    select(): void
    remove(): void
  }
  execCommand(cmd: string): boolean
}

export type ClipboardEnv = { clipboard?: ClipboardLike; doc?: DocLike }

function legacyCopy(text: string, doc: DocLike): boolean {
  const area = doc.createElement('textarea')
  area.value = text
  area.readOnly = true
  area.setAttribute('aria-hidden', 'true')
  Object.assign(area.style, { position: 'fixed', top: '0', left: '-9999px', opacity: '0' })
  doc.body.append(area as never)
  try {
    area.select()
    return doc.execCommand('copy')
  } catch {
    return false
  } finally {
    area.remove()
  }
}

/**
 * Copies text. Call it straight from the click handler: the async clipboard API needs a secure
 * context (https or localhost), so on a plain http LAN address it falls back to a hidden
 * textarea and `execCommand('copy')`. Resolves to whether the text was copied.
 */
export async function copyText(text: string, env: ClipboardEnv = browserEnv()): Promise<boolean> {
  const { clipboard, doc } = env
  if (clipboard) {
    try {
      await clipboard.writeText(text)
      return true
    } catch {
      // fall through to the legacy path
    }
  }
  return doc ? legacyCopy(text, doc) : false
}

function browserEnv(): ClipboardEnv {
  return {
    clipboard: typeof navigator === 'undefined' ? undefined : navigator.clipboard,
    doc: typeof document === 'undefined' ? undefined : (document as unknown as DocLike),
  }
}
