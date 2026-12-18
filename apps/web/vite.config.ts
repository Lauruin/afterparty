import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const server = 'http://localhost:2567'

/** Colyseus room socket path, optionally with a query string. */
export const ROOM_SOCKET = '^/[A-Za-z0-9_-]{8,}/[A-Za-z0-9_-]+(\\?.*)?$'

export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    proxy: {
      '/api': server,
      '/packs': server,
      // Colyseus matchmaking (HTTP) ...
      '/matchmake': { target: server, ws: true },
      // ... and the room socket `/<processId>/<roomId>?reconnectionToken=…` (processId is >= 8
      // chars, which keeps SPA routes such as /play/ABCD out of the proxy). Vite matches the URL
      // *with* its query string, so the pattern must allow one (without it every join hung on
      // "Connecting…", D58).
      [ROOM_SOCKET]: { target: server, ws: true },
    },
  },
  build: { outDir: 'dist', manifest: true, chunkSizeWarningLimit: 1700 },
})
