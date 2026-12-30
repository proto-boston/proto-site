// npm test: the people of the Protoverse as figures (protoverse/figure.ts).

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BODIES, BODY_PARTS, CLIPS, EYES, FACE_OF, FACES, FRAMES, HAIRDOS, HAIR_PARTS, HAIRS, JOINTS, LOOKS, MARKS, OUTFITS, HIGHFIVE_AT, poses, SIT_LOOP, STRIDE, type Clip } from './figure.ts'

const all = poses()
const WIDTH = 8
const joint = (frame: number, name: (typeof JOINTS)[number]) => {
  const at = (frame * JOINTS.length + JOINTS.indexOf(name)) * WIDTH
  return { x: all[at], y: all[at + 1], z: all[at + 2], scale: all[at + 3] }
}
const apart = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
const framesOf = (clip: Clip) => Array.from({ length: CLIPS[clip].frames }, (_, at) => CLIPS[clip].start + at)

test('there are enough hairs and outfits, each inside its limit of parts and in real marks', () => {
  assert.ok(HAIRS.length >= 16 && OUTFITS.length >= 8)
  assert.equal(BODIES.length, OUTFITS.length)
  assert.equal(HAIRDOS.length, HAIRS.length)
  for (const parts of BODIES) {
    assert.ok(parts.length <= BODY_PARTS && BODY_PARTS <= 40)
    assert.ok(parts.filter((part) => part.kind !== 'dot').length <= 26)
  }
  for (const parts of HAIRDOS) assert.ok(parts.length > 0 && parts.length <= HAIR_PARTS)
  for (const part of [...BODIES, ...HAIRDOS].flat()) {
    assert.ok(part.mark > 1 && part.mark < MARKS.length)
    assert.ok(part.joint >= 0 && part.joint < JOINTS.length && (part.toJoint ?? 0) < JOINTS.length)
    assert.ok((part.second ?? 0) < MARKS.length && (part.pattern ?? 0) <= 3)
  }
})

test('the first parts of every body are its open eyes, the ones that blink', () => {
  for (const parts of BODIES) assert.ok(parts.slice(0, EYES).every((part) => part.kind === 'dot' && MARKS[part.mark] === 'eye'))
})

test('every face has two eyes and a mouth of its own, and no two faces are the same', () => {
  const shown = FACES.map((_, face) => BODIES[0].filter((part) => part.kind === 'dot' && part.joint === JOINTS.indexOf('head') && ((part.faces ?? 0) >> face) & 1))
  for (const marks of shown) {
    assert.equal(marks.filter((part) => part.at[1] > -2 && MARKS[part.mark] === 'eye').length, 2)
    assert.ok(marks.some((part) => part.at[1] < -3))
  }
  assert.equal(new Set(shown.map((marks) => JSON.stringify(marks.map((part) => [part.at, part.size])))).size, FACES.length)
  for (const face of Object.values(FACE_OF)) assert.ok(FACES.includes(face))
})

test('no two bodies are alike, and no two hairs', () => {
  assert.equal(new Set(BODIES.map((parts) => JSON.stringify(parts))).size, BODIES.length)
  assert.equal(new Set(HAIRDOS.map((parts) => JSON.stringify(parts))).size, HAIRDOS.length)
})

test('the poses hold every joint of every frame, all of them real numbers', () => {
  assert.ok(JOINTS.length <= 28)
  assert.equal(all.length, FRAMES * JOINTS.length * WIDTH)
  assert.ok(all.every(Number.isFinite))
  const clips = Object.values(CLIPS).sort((a, b) => a.start - b.start)
  clips.forEach((clip, at) => assert.equal(clip.start, at ? clips[at - 1].start + clips[at - 1].frames : 0))
  assert.equal(clips.at(-1)!.start + clips.at(-1)!.frames, FRAMES)
  assert.ok(SIT_LOOP > 0 && SIT_LOOP < CLIPS.sit.frames)
})

test('a figure stands about 44 tall with its feet on the ground', () => {
  const frame = CLIPS.idle.start
  assert.ok(Math.abs(joint(frame, 'head').y + 8.5 - 44) < 1.5)
  assert.ok(Math.abs(joint(frame, 'footL').y) < 0.01 && Math.abs(joint(frame, 'footR').y) < 0.01)
})

test('arms and legs keep their length through every clip', () => {
  for (let frame = 0; frame < FRAMES; frame++) {
    for (const side of ['L', 'R'] as const) {
      assert.ok(Math.abs(apart(joint(frame, `shoulder${side}`), joint(frame, `elbow${side}`)) - 6.3) < 0.05, `upper arm, frame ${frame}`)
      assert.ok(apart(joint(frame, `elbow${side}`), joint(frame, `hand${side}`)) < 6.35, `forearm, frame ${frame}`)
      assert.ok(Math.abs(apart(joint(frame, `hip${side}`), joint(frame, `knee${side}`)) - 5.6) < 0.05, `thigh, frame ${frame}`)
    }
  }
})

test('a planted foot is carried back at the speed the stride says, so it doesn’t slide', () => {
  for (const clip of ['walk', 'run'] as const) {
    const frames = framesOf(clip)
    const perFrame = (STRIDE[clip] * 8 * Math.SQRT2) / frames.length
    let planted = 0
    frames.forEach((frame, at) => {
      const [now, next] = [joint(frame, 'footL'), joint(frames[(at + 1) % frames.length], 'footL')]
      if (now.y > 0.001 || next.y > 0.001) return
      planted++
      assert.ok(Math.abs(now.z - next.z - perFrame) < 0.01, `${clip}, frame ${at}`)
    })
    assert.ok(planted >= 3, clip)
  }
})

test('running leaves the ground and walking never does', () => {
  const air = (clip: Clip) => framesOf(clip).some((frame) => joint(frame, 'footL').y > 0.3 && joint(frame, 'footR').y > 0.3)
  assert.ok(air('run'))
  assert.ok(!air('walk'))
})

test('what is held has no size outside the clips that hold it', () => {
  const holds: Partial<Record<Clip, readonly string[]>> = { hold: ['sign', 'stick', 'stick2'], type: ['sign', 'laptop'], sketch: ['sign', 'stick'], tinker: ['sign', 'stick'], play: ['sign'], read: ['sign', 'laptop'], phone: ['sign'], sip: ['cup'] }
  for (const [clip, { start, frames }] of Object.entries(CLIPS)) {
    for (let frame = start; frame < start + frames; frame++) {
      for (const prop of ['sign', 'laptop', 'stick', 'stick2', 'cup'] as const) assert.equal(joint(frame, prop).scale > 0, (holds[clip as Clip] ?? []).includes(prop), `${clip}: ${prop}`)
    }
  }
})

test('clips that play once end standing at rest, and a high five reaches head height', () => {
  const rest = CLIPS.shrug.start + CLIPS.shrug.frames - 1
  for (const clip of ['stretch', 'yawn', 'highfive', 'shrug', 'facepalm', 'beckon'] as const) {
    const last = CLIPS[clip].start + CLIPS[clip].frames - 1
    assert.ok(!CLIPS[clip].loop)
    for (const name of ['pelvis', 'handL', 'handR', 'head'] as const) assert.ok(apart(joint(last, name), joint(rest, name)) < 0.01, `${clip}: ${name}`)
  }
  const hand = joint(CLIPS.highfive.start + HIGHFIVE_AT, 'handR')
  assert.ok(Math.abs(hand.y - 34) < 2 && hand.z > 7 && hand.x < 0)
})

test('skin and hair come as pairs of colours, in a wide range', () => {
  assert.ok(LOOKS.skin.length >= 8 && LOOKS.hair.length >= 10)
  for (const pair of [...LOOKS.skin, ...LOOKS.hair, ...LOOKS.tops, ...LOOKS.legs, ...LOOKS.held]) assert.ok(pair.every((colour) => /^#[0-9a-f]{6}$/.test(colour)))
})
