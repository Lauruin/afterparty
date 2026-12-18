import { applyThemeToDocument } from '@afterparty/theme'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App.tsx'
import '@afterparty/theme/global.css'
import './i18n/index.ts'

// Default theme's CSS variables before the first paint; sessions/Studio switch later (T7.17).
applyThemeToDocument()

const root = document.getElementById('root')
if (!root) throw new Error('#root not found')
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
