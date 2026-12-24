import type { Plugin } from 'vite'
import { createMockHandler } from './server'

export function nimbusMockPlugin(): Plugin {
  const handler = createMockHandler()
  return {
    name: 'nimbus-mock-api',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = req.url || ''
        if (!url.startsWith('/api/v1')) {
          next()
          return
        }
        void handler(req, res)
      })
    },
  }
}
