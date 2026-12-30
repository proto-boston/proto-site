import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseCsv, parseWhen, readExport } from '../../../shared/checkinFile.ts'
import { onTheDay } from './attendance.ts'

test('CSV keeps commas, quotes and line breaks inside quotes', () => {
  assert.deepEqual(parseCsv('\uFEFFname,note\r\n"Ito, Sam","said ""hi""\nthere"\r\n\r\n'), [
    ['name', 'note'],
    ['Ito, Sam', 'said "hi"\nthere'],
  ])
})

test('a sheet’s time is Boston’s, summer and winter', () => {
  assert.equal(parseWhen('1/21/2027 18:04:12'), '2027-01-21 23:04:12')
  assert.equal(parseWhen('7/1/2027 6:04:12 PM'), '2027-07-01 22:04:12')
  assert.equal(parseWhen('2027-01-21T23:04:12.000Z'), '2027-01-21 23:04:12')
  assert.equal(parseWhen('last Tuesday'), null)
})

test('a Luma export reads registrations and leaves out people who aren’t going', () => {
  const parsed = readExport('api_id,name,email,approval_status,created_at\ngst-1,Ana Ruiz,ANA@bu.edu,approved,2027-01-10T12:00:00Z\ngst-2,Bo Lin,bo@bu.edu,declined,2027-01-10T12:00:00Z\n', 'luma')
  assert.deepEqual(parsed.rows, [{ externalId: 'gst-1', name: 'Ana Ruiz', email: 'ana@bu.edu', at: '2027-01-10 12:00:00' }])
  assert.equal(parsed.skipped[0].reason, 'Not going')
})

test('form answers need a time, and the same answer twice is one', () => {
  const csv = 'Timestamp,Full name,Email address\n1/21/2027 18:04:12,Ana Ruiz,ana@bu.edu\n1/21/2027 18:04:12,Ana Ruiz,ana@bu.edu\n,Bo,bo@bu.edu\n'
  const parsed = readExport(csv, 'google_form')
  assert.equal(parsed.rows.length, 1)
  assert.deepEqual(parsed.skipped.map((row) => row.reason), ['Repeated in the file', 'The timestamp couldn’t be read'])
  assert.match(readExport('Full name\nAna', 'google_form').problem ?? '', /Timestamp/)
})

test('checking in after midnight still belongs to that night; another day doesn’t', () => {
  assert.equal(onTheDay('2027-01-22 05:30:00', '2027-01-21'), true)
  assert.equal(onTheDay('2027-01-21 23:00:00', '2027-01-21'), true)
  assert.equal(onTheDay('2027-01-23 23:00:00', '2027-01-21'), false)
})

test('a file with other headings reads once someone says which is which, and that choice doesn’t break the next file', () => {
  const odd = 'When did you arrive?,Who are you?,School mail\n1/21/2027 18:04:12,Ana Ruiz,ana@bu.edu\n'
  assert.ok(readExport(odd, 'google_form').problem)
  const map = { at: 'when did you arrive?', name: 'Who are you?', email: 'School mail' }
  const parsed = readExport(odd, 'google_form', map)
  assert.equal(parsed.problem, null)
  assert.deepEqual(parsed.rows.map((row) => [row.name, row.email, row.at]), [['Ana Ruiz', 'ana@bu.edu', '2027-01-21 23:04:12']])
  assert.equal(readExport('Timestamp,Full name,Email address\n1/21/2027 18:04:12,Bo,bo@bu.edu\n', 'google_form', map).rows[0].email, 'bo@bu.edu')
  assert.equal(readExport('api_id,name,email,status\ng1,Bo,bo@bu.edu,declined\n', 'luma', { status: '' }).rows.length, 1)
})
