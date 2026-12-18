import { type SpritePack, summarizePack } from '@afterparty/sprites'
import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import { type Autosaver, createAutosaver, type SaveStatus } from './autosaver.ts'
import { docToPack } from './doc-convert.ts'
import { clearDraft, readDraft, writeDraft } from './draft.ts'
import { type EditorAction, type EditorState, initialState, reduce } from './editor-state.ts'
import { decodePack } from './frame-codec.ts'
import { apiErrorMessage, getSprite, putSprite, putSpriteKeepalive } from './sprites-api.ts'

type Action = EditorAction
const reducer = (s: EditorState | null, a: Action): EditorState | null =>
  a.type === 'load' ? initialState(a.doc) : s ? reduce(s, a) : s

export type DraftOffer = { savedAt: string }

/** Same content, ignoring `updatedAt`: a draft equal to the server copy is not worth offering. */
const sameContent = (a: SpritePack, b: SpritePack) =>
  JSON.stringify({ ...a, updatedAt: '' }) === JSON.stringify({ ...b, updatedAt: '' })

/**
 * Loads one pack into the editor and saves it back automatically: debounced PUT, retry with
 * backoff, a localStorage draft for failures, a last-chance save when the page is hidden.
 */
export function usePackEditor(
  id: string | null,
  opts: { forbidden: string; onSaved: (summary: ReturnType<typeof summarizePack>) => void },
) {
  const [state, dispatch] = useReducer(reducer, null)
  const [status, setStatus] = useState<SaveStatus>('saved')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [draft, setDraft] = useState<(DraftOffer & { pack: SpritePack }) | null>(null)
  const saver = useRef<Autosaver<SpritePack> | null>(null)
  /** Bumped to start a fresh saver for the same pack (after a cancelled save-stop). */
  const [saverEpoch, setSaverEpoch] = useState(0)
  /** The doc object that came from the server: changes of it are not edits. */
  const baseline = useRef<unknown>(null)
  const onSaved = useRef(opts.onSaved)
  onSaved.current = opts.onSaved
  // Language changes must not reload the pack or recreate the saver (unsaved edits would be lost).
  const forbidden = useRef(opts.forbidden)
  forbidden.current = opts.forbidden

  // One saver per open pack; switching packs flushes the old one first.
  // biome-ignore lint/correctness/useExhaustiveDependencies: saverEpoch only restarts the saver
  useEffect(() => {
    if (!id) return
    setStatus('saved')
    setSaveError(null)
    const s = createAutosaver<SpritePack>({
      put: async (pack) => {
        writeDraft(pack)
        await putSprite(pack)
      },
      onStatus: (next, err) => {
        if (saver.current !== s) return // a saver of a pack that was closed meanwhile
        setStatus(next)
        if (next === 'error') setSaveError(apiErrorMessage(err, forbidden.current))
        else if (next === 'saved') setSaveError(null)
      },
      onSaved: (pack, pending) => {
        if (!pending) clearDraft(pack.id)
        onSaved.current(summarizePack(pack, new Date().toISOString()))
      },
    })
    saver.current = s
    return () => {
      saver.current = null
      void s.dispose({ flush: true })
    }
  }, [id, saverEpoch])

  // Load the pack (and look for a draft left by a failed save).
  useEffect(() => {
    if (!id) return
    let cancelled = false
    setLoading(true)
    setError(null)
    setDraft(null)
    getSprite(id)
      .then(async (pack) => {
        const doc = await decodePack(pack)
        if (cancelled) return
        baseline.current = doc
        dispatch({ type: 'load', doc })
        const saved = readDraft(id)
        if (saved && !sameContent(saved.pack, pack))
          setDraft({ savedAt: saved.savedAt, pack: saved.pack })
        else if (saved) clearDraft(id)
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(apiErrorMessage(e, forbidden.current))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [id])

  // Every change of the document (but not the load itself) goes to the saver.
  const doc = state?.doc
  useEffect(() => {
    if (!doc || doc.id !== id || doc === baseline.current) return
    saver.current?.change(() => docToPack(doc))
  }, [doc, id])

  // The page is going away: keep a draft and try one last request.
  useEffect(() => {
    const flush = () => {
      const pack = saver.current?.peek()
      if (!pack) return
      writeDraft(pack)
      putSpriteKeepalive(pack)
    }
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush()
    }
    window.addEventListener('pagehide', flush)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.removeEventListener('pagehide', flush)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [])

  const restoreDraft = useCallback(async () => {
    if (!draft) return
    try {
      const restored = await decodePack(draft.pack)
      baseline.current = null // not from the server: the change effect will save it
      dispatch({ type: 'load', doc: restored })
      setDraft(null)
    } catch (e) {
      setError(apiErrorMessage(e, forbidden.current))
    }
  }, [draft])

  const discardDraft = useCallback(() => {
    if (id) clearDraft(id)
    setDraft(null)
  }, [id])

  const retry = useCallback(() => saver.current?.retry(), [])
  const flush = useCallback(async () => {
    await saver.current?.flush()
  }, [])
  /** Stop saving this pack (before it is deleted, so a late autosave cannot bring it back). */
  const cancelSaves = useCallback(async () => {
    const s = saver.current
    saver.current = null
    if (id) clearDraft(id)
    await s?.dispose({ flush: true })
  }, [id])
  /** Undo `cancelSaves` when the delete did not go through: the pack lives on and keeps saving. */
  const resumeSaves = useCallback(() => setSaverEpoch((n) => n + 1), [])
  const ready = !!state && state.doc.id === id && !loading

  return {
    state: ready ? state : null,
    dispatch,
    status,
    loading,
    error,
    saveError,
    draft: draft ? { savedAt: draft.savedAt } : null,
    restoreDraft,
    discardDraft,
    retry,
    flush,
    cancelSaves,
    resumeSaves,
  }
}
