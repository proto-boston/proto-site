import assert from 'node:assert/strict'
import { test } from 'node:test'
import { testApp } from './api.ts'

test('the portal answers a session and refuses everyone else', async () => {
  const app = testApp()
  const team = await app.as('team@proto.test')
  assert.equal((await team.get('/api/admin/me')).body.level, 'team')
  assert.equal((await app.anon.get('/api/admin/me')).status, 401)
  const crossSite = await app.request('/api/admin/contacts', { method: 'POST', headers: { Origin: 'https://elsewhere.test' } })
  assert.equal(crossSite.status, 403)
})
