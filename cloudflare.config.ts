import { bindings, defineConfig, exports } from 'cf/config'
import * as entrypoint from './cloudflare/worker.ts' with { type: 'cf-worker' }

export default defineConfig({
  worker: {
    name: process.env.SOCIALGAME_WORKER_NAME || 'socialgame',
    entrypoint,
    compatibilityDate: '2026-12-20',
    compatibilityFlags: ['nodejs_compat'],
    workersDev: true,
    previewUrls: false,
    observability: { enabled: false },
    assets: { htmlHandling: 'none' },
    env: {
      ASSETS: bindings.assets(),
      HOST_PASSWORD: bindings.secret(),
    },
    exports: {
      TvCodes: exports.durableObject({ storage: 'sqlite' }),
      Match: exports.durableObject({ storage: 'sqlite' }),
    },
  },
})
