// Scouting with something in it, to click around: `npm run demo:scouting`, then open the link it prints.
// Everyone is made up, and it all lives in a throwaway local database.
import { spawn } from 'node:child_process'
import { day } from './state.mjs'

const PORT = process.env.PORT ?? '5190'
const origin = `http://localhost:${PORT}`
const server = spawn(process.execPath, ['e2e/serve.mjs'], { stdio: 'inherit', env: { ...process.env, PORT } })
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.kill())

const month = day(0).slice(0, 7)
async function call(who, method, path, body) {
  const response = await fetch(`${origin}/api/admin/scouting${path}`, { method, headers: { Origin: origin, Cookie: `__Host-proto_session=e2e-${who}`, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) })
  const text = await response.text()
  if (!response.ok) throw new Error(`${method} ${path}: ${response.status} ${text}`)
  return text ? JSON.parse(text) : null
}
async function add(who, name, stages, more = {}) {
  const { item } = await call(who, 'POST', '/people', { name, tracks: Object.keys(stages), ...more })
  for (const [kind, stage] of Object.entries(stages)) if (item[kind].stage !== stage) await call(who, 'PATCH', `/tracks/${item[kind].id}`, { version: 1, stage })
  return item
}
async function score(who, track, key, ratings) {
  const { items } = await call(who, 'GET', '/fit/profiles')
  const profile = items.find((entry) => entry.key === key)
  await call(who, 'POST', `/tracks/${track.id}/fit`, { versionId: profile.versionId, answers: profile.criteria.map((criterion, index) => (ratings[index] === null ? { criterionId: criterion.id, rating: null } : { criterionId: criterion.id, rating: ratings[index], evidenceKind: 'link', evidenceUrl: 'https://example.com/project', observedOn: day(-3) })) })
}

// The migrations alone can take a couple of minutes on a slow disk, so wait well past that, unless the server has quit.
const giveUp = Date.now() + 300_000
for (;;) {
  if (await fetch(`${origin}/api/content/events`).then((response) => response.ok, () => false)) break
  if (server.exitCode !== null || Date.now() > giveUp) throw new Error('The server didn’t start.')
  await new Promise((resolve) => setTimeout(resolve, 500))
}
const avery = await add('ana', 'Avery Chen', { builder: 'conversation' }, { headline: 'Campus accessibility tool', project: 'An assistive campus navigation prototype. Maps step-free routes between BU buildings, tested with six students.', source: 'Hackathon', email: 'avery@example.com', url: 'https://example.com/avery', nextStep: 'Send Build Night invitation', nextDue: day(2) })
const maya = await add('ana', 'Maya Brooks', { builder: 'engaged', prospect: 'opportunity_identified' }, { personKey: 'm1', headline: 'Early-stage climate startup', project: 'Makes building energy use easier to understand. Two pilot buildings, looking for a technical co-founder.', source: 'Referral', nextStep: 'Discuss mentor introduction', nextDue: day(-1) })
const noah = await add('ben', 'Noah Silva', { builder: 'contacted', prospect: 'researching' }, { headline: 'Open-source networking project', project: 'Network troubleshooting tools with 400 GitHub stars.', source: 'GitHub', nextStep: 'Follow up on project', nextDue: day(4) })
const amara = await add('ana', 'Amara Reed', { builder: 'invited' }, { headline: 'First-time builder', project: 'Exploring a campus project', source: 'Classmate', nextStep: 'Check event RSVP', nextDue: day(6) })
await add('head', 'Nina Patel', { builder: 'discovered' }, { headline: 'Student hardware prototype', project: 'Low-cost air quality sensor kit', source: 'Club demo', ownerEmail: null })
const leo = await add('ben', 'Leo Martins', { prospect: 'referral_review' }, { headline: 'Developer tools venture', project: 'Testing tools for small teams. Twelve paying teams.', source: 'Referral', nextStep: 'Review founder referral', nextDue: day(3) })
const priya = await add('head', 'Priya Raman', { builder: 'engaged', prospect: 'conversation' }, { headline: 'Study group matching app', project: 'Matches students in the same class. 300 sign-ups in the first week.', source: 'Build Night', email: 'priya@example.com', nextStep: 'Ask what support would help', nextDue: day(1) })
const theo = await add('dev', 'Theo Grant', { builder: 'conversation' }, { headline: 'Robotic arm for the lab', project: 'A 3D-printed arm under $200', source: 'Robotics Society', nextStep: 'Introduce to Avery', nextDue: day(5) })
const sofia = await add('cleo', 'Sofia Marin', { builder: 'contacted' }, { headline: 'Interactive art installations', project: 'Light sculptures that react to sound', source: 'Instagram', nextStep: 'Reply about the spring show', nextDue: day(2) })
const kai = await add('dev', 'Kai Tanaka', { prospect: 'connected' }, { headline: 'Battery monitoring startup', project: 'Monitors e-bike batteries for shops', source: 'Pitch night' })
await score('ana', avery.builder, 'build_night', [100, 75, 75, 75])
await score('ana', maya.builder, 'build_night', [75, 100, null, 50])
await score('ana', maya.prospect, 'founder', [75, 100, null, 75])
await score('ben', noah.builder, 'build_night', [75, 50, null, 25])
await score('ben', noah.prospect, 'founder', [75, 50, null, 50])
await score('ana', amara.builder, 'build_night', [25, 50, 50, null])
await score('ben', leo.prospect, 'founder', [100, 75, 75, 100])
await score('head', priya.builder, 'build_night', [75, 75, 100, 75])
await score('head', priya.prospect, 'founder', [75, 50, 50, null])
await score('dev', theo.builder, 'build_night', [100, 50, 50, 75])
await score('dev', kai.prospect, 'founder', [100, 100, 75, 75])
await score('cleo', sofia.builder, 'build_night', [50, null, null, 50])
await call('ana', 'PATCH', `/tracks/${maya.prospect.id}`, { version: 2, venture: 'Software for building managers, sold per building.', supportNeeds: 'A technical mentor, and one intro to a property manager.' })
for (const [who, track, label] of [['ana', maya.prospect, 'Pitch deck'], ['ana', maya.prospect, 'Pilot results'], ['ana', avery.builder, 'Project repository'], ['ana', avery.builder, 'Demo video'], ['ben', leo.prospect, 'Product walkthrough']]) await call(who, 'POST', `/tracks/${track.id}/artifacts`, { label, url: `https://example.com/${label.toLowerCase().replaceAll(' ', '-')}` })
for (const [who, track, kind, ago, body] of [
  ['ana', maya.prospect, 'call', 9, 'Walked through the two pilots. Managers like the weekly summary most.'],
  ['ana', avery.builder, 'meeting', 4, 'Showed the prototype. Wants to meet someone who does hardware.'],
  ['ben', leo.prospect, 'call', 3, 'Asked about investor introductions. Happy to share numbers.'],
  ['head', priya.builder, 'coffee', 2, 'Growing faster than expected. Worried about moderation.'],
  ['dev', theo.builder, 'meeting', 5, 'The arm works. Needs help with the software.'],
]) await call(who, 'POST', `/tracks/${track.id}/conversations`, { kind, happenedOn: day(-ago), body })

const { items: events } = await call('ana', 'GET', '/events')
const [next, last, first] = events
for (const [event, person, status] of [[first, maya, 'attended'], [last, maya, 'attended'], [last, avery, 'attended'], [last, amara, 'no_show'], [first, priya, 'attended'], [last, priya, 'attended'], [last, theo, 'attended'], [next, avery, 'registered'], [next, amara, 'invited']]) await call('head', 'POST', '/engagement', { eventId: event.id, contactId: person.id, status, evidence: status === 'attended' ? 'Check-in form' : '' })
await call('ana', 'POST', `/tracks/${maya.prospect.id}/conversations`, { kind: 'coffee', happenedOn: day(-2), body: 'Would like to find a technical mentor.' })
const step = async (who, id, version, body) => call(who, 'POST', `/opportunities/${id}/step`, { version, ...body })
const deal = async (who, track, type, title) => {
  const { item } = await call(who, 'POST', '/opportunities', { trackId: track.id, type, title, dueOn: day(8) })
  await call(who, 'POST', `/opportunities/${item.id}/interest`, { version: 1, interest: 'confirmed', scope: 'One introduction', on: day(-1) })
  return item.id
}
const mentor = await deal('ana', maya.prospect, 'mentorship', 'Technical mentor introduction')
await step('ana', mentor, 2, { step: 'arrange' })
await step('ana', mentor, 3, { step: 'connect', on: day(0), outcome: 'Meeting every two weeks', evidenceKind: 'meeting', evidenceText: 'First call done' })
await step('ben', await deal('ben', leo.prospect, 'vc_introduction', 'Investor introduction'), 2, { step: 'request_review' })
await call('ana', 'POST', '/opportunities', { trackId: maya.prospect.id, type: 'founders_circle', title: 'Founders Circle referral' })

await call('ana', 'POST', '/campus', { kind: 'organization', title: 'Student Robotics Society', project: 'Hardware builder community', nextStep: 'Plan joint Build Night', nextDue: day(5) })
await call('ana', 'POST', '/campus', { kind: 'collaboration', title: 'Accessibility × Hardware', project: 'Explore a hardware collaboration' })
await call('ben', 'POST', '/requests', { type: 'review', title: 'Review founder opportunity', to: 'ana@example.com', context: 'Could you review the stated support needs?', dueOn: day(3), record: { kind: 'track', id: leo.prospect.id } })
await call('ana', 'POST', '/requests', { type: 'handoff', title: 'Take on Amara Reed', to: 'ben@example.com', record: { kind: 'track', id: amara.builder.id } })
await call('ben', 'POST', '/content', { title: 'Build Night recap', kind: 'video', channel: 'instagram', assets: [{ kind: 'trov', reference: '58' }] })
const { item: win } = await call('ana', 'POST', '/content', { title: 'Accessibility project win', kind: 'win_nomination', channel: 'wins_wall', contactId: avery.id })
await call('head', 'POST', `/content/${win.id}/step`, { version: 1, step: 'approve', consentNeeded: true })
// Agreed to, on the Wins page as a draft, checked, and waiting on a scout and then an admin.
await call('ana', 'PUT', `/content/${win.id}/consents`, { personName: 'Avery Chen', contactId: avery.id, channel: 'wins_wall', status: 'given', evidence: 'Said yes at Build Night' })
const { item: nominated } = await call('head', 'POST', `/content/${win.id}/nominate`, {})
await call('ana', 'PUT', `/wins/${nominated.winId}/verification`, { version: 0, verified: true, evidence: 'Listed on the hackathon’s results page' })
for (const [email, targets] of [[null, { builders_discovered: 30, conversations: 16, event_invitations: 20, connections_made: 8 }], ['ana@example.com', { builders_discovered: 15, conversations: 8, event_invitations: 10, connections_made: 1 }], ['ben@example.com', { builders_discovered: 15 }]]) await call('head', 'PUT', '/targets', { month, scoutEmail: email, targets })
await call('head', 'POST', '/posts', { kind: 'announcement', title: 'Spring scouting priorities', body: 'Meaningful builder conversations, Build Night participation and confirmed support needs. Check the directory before contacting someone.' })
await call('ben', 'POST', '/posts', { kind: 'team_note', body: 'Record the next step and source whenever you add a prospect.' })
await call('head', 'POST', '/objectives', { month, title: 'Discover student builders', detail: 'Meet students working on projects and invite them to spring events.', ownerEmail: 'ana@example.com', dueOn: day(2) })
await call('head', 'POST', '/objectives', { month, title: 'Campus community outreach', detail: 'Meet two clubs and plan one joint night.', ownerEmail: 'cleo@example.com', dueOn: day(3) })
await call('head', 'POST', '/objectives', { month, title: 'Community scouting', detail: 'Bring builders into the room.', ownerEmail: null })
console.log(`\nReady: ${origin}/admin/scouting\nSign in with the button for full access. To be someone else, run this in the browser's console and reload\n(head, ana, ben, cleo, dev, board, community, reviewer, publisher, plain):\n  document.cookie = '__Host-proto_session=e2e-head; path=/; secure'\n`)
