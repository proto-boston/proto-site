// Lets Node load the Worker as it is written, for API tests: relative imports without an
// extension resolve to their .ts file, and Vite's import.meta.env reads as a production build
// (so local sign-in stays off, as it is on the live site).
import { existsSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { fileURLToPath } from 'node:url'

registerHooks({
  resolve(specifier, context, next) {
    if (/^\.{1,2}\//.test(specifier) && context.parentURL && !/\.[cm]?[jt]sx?$|\.json$/.test(specifier)) {
      for (const suffix of ['.ts', '/index.ts']) {
        const url = new URL(specifier + suffix, context.parentURL)
        if (existsSync(fileURLToPath(url))) return next(url.href, context)
      }
    }
    return next(specifier, context)
  },
  load(url, context, next) {
    const loaded = next(url, context)
    if (!url.includes('/worker/') || url.includes('/node_modules/') || !loaded.source) return loaded
    return { ...loaded, source: String(loaded.source).replaceAll('import.meta.env.DEV', 'false') }
  },
})
