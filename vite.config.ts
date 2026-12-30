import { cloudflare } from '@cloudflare/vite-plugin'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
// The Cloudflare plugin runs worker/ in the Workers runtime during `vite dev`, with a local D1,
// so the site and its API share one port, as they do in production. PROTO_STATE_DIR points the
// local D1 somewhere other than .wrangler/state (handy for running two dev servers at once).
export default defineConfig({
  // A second dev server keeps its own cache too, or the two would rewrite each other's.
  cacheDir: process.env.PROTO_STATE_DIR ? `${process.env.PROTO_STATE_DIR}/vite` : undefined,
  plugins: [
    react(),
    cloudflare({
      persistState: process.env.PROTO_STATE_DIR ? { path: process.env.PROTO_STATE_DIR } : true,
      // Two servers would fight over the debugger's port.
      inspectorPort: process.env.PROTO_STATE_DIR ? false : undefined,
    }),
  ],
})
