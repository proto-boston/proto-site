// A dev server on a fresh local database: real migrations, made-up people. Never touches the
// database `npm run dev` uses, and nothing here can reach a deployed one.
import { execFileSync, spawn } from 'node:child_process'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { backup, DatabaseSync } from 'node:sqlite'
import { teamSql } from './seed.mjs'
import { databaseOf, pristineOf, stateOf } from './state.mjs'

const PORT = process.env.PORT ?? '5199'
const state = stateOf(PORT)
rmSync(state, { recursive: true, force: true })
mkdirSync(state, { recursive: true })
const run = (...args) => execFileSync(process.execPath, ['node_modules/wrangler/bin/wrangler.js', 'd1', ...args, '--local', '--persist-to', state], { stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, CI: '1' } })

// The stress test's thousands of rows (e2e/stress.mjs).
writeFileSync(`${state}/seed.sql`, [teamSql(), process.env.BULK_SQL ?? ''].join('\n'))
run('migrations', 'apply', 'DB')
run('execute', 'DB', `--file=${state}/seed.sql`)

// Each browser test starts from this copy (e2e/people.ts).
const seeded = new DatabaseSync(databaseOf(PORT))
await backup(seeded, pristineOf(PORT))
seeded.close()

const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--port', PORT, '--strictPort'], { stdio: 'inherit', env: { ...process.env, PROTO_STATE_DIR: state } })
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => vite.kill())
vite.on('exit', (code) => process.exit(code ?? 0))
