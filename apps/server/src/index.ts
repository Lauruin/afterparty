import { existsSync } from 'node:fs'
import { networkInterfaces } from 'node:os'
import { loadConfig } from './config.ts'
import { createLogger } from './log.ts'
import { joinBase } from './net.ts'
import { startServer } from './server.ts'

const config = loadConfig()
const log = createLogger(config.logLevel)

const server = await startServer(config, { log })
const base = joinBase({
  publicUrl: config.publicUrl,
  port: server.port,
  interfaces: networkInterfaces(),
})

log.info(`Afterparty server ${config.version} listening on ${config.host}:${server.port}`)
log.info(`packs: ${config.packsDir}`)
log.info(
  existsSync(config.webDistDir)
    ? `serving web app from ${config.webDistDir}`
    : 'web app not built (apps/web/dist missing): API and WebSocket only',
)
log.info(`players join at ${base.base}${base.loopbackOnly ? ' (no LAN address found!)' : ''}`)
