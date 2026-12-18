import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { AgentPromptStep } from './AgentPromptStep.tsx'
import { ImportDeckStep } from './ImportDeckStep.tsx'
import { ImportFilesStep } from './ImportFilesStep.tsx'
import { fetchImportDecks, type ImportDeck } from './import-api.ts'

/** Create > Import: deck, agent prompt and bundle, then the files the agent wrote. */
export function ImportFlow() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const wanted = params.get('deck')
  const [decks, setDecks] = useState<ImportDeck[] | null>(null)
  const [picked, setPicked] = useState<string | null>(null)

  const reload = useCallback(() => {
    fetchImportDecks()
      .then(setDecks)
      .catch(() => setDecks((d) => d ?? []))
  }, [])
  useEffect(reload, [reload])

  // ?deck=<slug> preselects; a deck that vanished is no selection.
  const slug = picked ?? wanted
  const deck = decks?.find((d) => d.slug === slug) ?? null

  return (
    <>
      <ImportDeckStep
        decks={decks}
        selected={deck?.slug ?? null}
        onSelect={setPicked}
        onDecksChanged={reload}
      />
      <AgentPromptStep deck={deck} />
      <ImportFilesStep
        key={deck?.slug ?? ''}
        deck={deck}
        onImported={reload}
        onPlay={(s) => navigate(`/studio/play?pack=${encodeURIComponent(s)}`)}
      />
    </>
  )
}
