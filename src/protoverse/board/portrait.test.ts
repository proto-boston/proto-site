// npm test: everyone's face, whatever they wear.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { HAIRS, LOOKS, OUTFITS } from '../figure.ts'
import { PORTRAIT, portrait } from './portrait.ts'

const look = { hair: 0, outfit: 0, skin: 2, locks: 0, top: 0, trim: 0, legs: 0, shoes: 0 }

test('every head of hair and every outfit leaves the face to be seen, with both eyes', () => {
  for (const hair of HAIRS.keys()) {
    for (const outfit of OUTFITS.keys()) {
      const cells = portrait({ id: 1, look: { ...look, hair, outfit } })
      const name = `${HAIRS[hair]} in ${OUTFITS[outfit]}`
      assert.equal(cells.length, PORTRAIT * PORTRAIT)
      const eyes = cells.flatMap((color, at) => (color === '#0b1a24' && at < cells.length * 0.55 ? [at % PORTRAIT] : []))
      assert.ok(eyes.some((x) => x < PORTRAIT / 2) && eyes.some((x) => x >= PORTRAIT / 2), name)
      assert.ok(cells.filter((color) => color === LOOKS.skin[2][0]).length > 24, name)
    }
  }
})

test('someone who hasn’t chosen looks the same every time, and unlike the next person', () => {
  assert.deepEqual(portrait({ id: 7, look: null }), portrait({ id: 7, look: null }))
  assert.notDeepEqual(portrait({ id: 7, look: null }), portrait({ id: 8, look: null }))
})
