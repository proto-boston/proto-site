# Talent Scouting

A section of the portal at `/admin/scouting` for finding builders and founders, keeping up with them, and connecting them to events, people and opportunities. Four pages: Dashboard, Directory, Content & Wins, Scouts.

It's **on** wherever the site is deployed: `SCOUTING_ENABLED` is `"on"` in `wrangler.jsonc`, for production and previews. Setting it to `"off"` and deploying is the emergency switch: nothing answers, runs or shows, and the data stays.

## Look around

```
npm run demo:scouting     # made-up people in a throwaway local database
npm test                  # includes the API tests
npm run test:e2e          # browser tests, on installed Chrome
npm run stress:scouting   # 3,000 builders, 30 people at once, and 25 presses at the same moment
npm run limits:scouting   # what every page costs on Cloudflare's free plan
```

## Where things are

| | |
|---|---|
| `shared/scouting.ts` | Stages, labels, inputs, response shapes, default settings |
| `worker/routes/scouting/` | The API, under `/api/admin/scouting` |
| `worker/lib/scouting/access.ts` | Who may see and do what. Every list's SQL filter comes from here |
| `worker/lib/scouting/commit.ts` | The only way Scouting writes: change, then history, then the rest, in one batch |
| `worker/lib/scouting/metrics.ts` | What each number counts |
| `worker/lib/scouting/jobs.ts` | The hourly job: reports, reminders, clearing out |
| `worker/lib/scouting/cache.ts` | Team totals, kept until something changes |
| `worker/lib/scouting/find.ts` | One search over everyone Proto already knows |
| `worker/lib/scouting/review.ts`, `retention.ts` | Who can get in; how long things are kept |
| `worker/lib/scouting/wins.ts` | Checking a win, and what it takes to publish one |
| `shared/checkinFile.ts` | Reading Luma and Google Forms files, in the browser |
| `src/admin/scouting/` | The pages. `tones.ts` says what each color means |
| `migrations/0035` to `0043` | Its tables |

## Who gets in

A president sets **Talent Scouting** (Scout or Head of Scouting) and **Scouting content** (reviewer or publisher) on a role, on the Roles page. The migrations give nobody anything. Owners, admins and presidents have full access. Being able to sign in to the portal, or being on the board, isn't that.

- **Scouts** see everyone's builders and team-visible prospects in summary. Notes, conversations, fit and opportunities open only for people they look after.
- **The Head** opens every record, reassigns, sets targets, runs reports, and can restrict a prospect so only its scouts know they're one. The person is still in People, where anyone in the portal sees their name and email, but nothing there says they're being scouted.
- **The board** gets totals and announcements. Groups under 5 aren't given exactly.
- **Community** runs event check-in, and can name helpers for one event.

Scouting settings (on the Dashboard) change most of this without a deploy, including which opportunities need a review and who gives it. Only presidents and admins change permissions and review rules.

Rules that aren't settings: nobody approves their own opportunity or content; a transfer needs the recipient or the Head, either one; nothing goes out without consent for that channel; an approval or a referral never gives anyone access to anything.

**Checking who has access:** an admin opens Settings on the Dashboard, then Who can get in. It lists every portal account, what Scouting shows them and why, worked out by the same code that lets them in, and below it the changes worth a second look: roles given or taken, settings, restrictions, deletions. Before the first deploy, `scripts/scouting-preflight.sql` gives the same list of people with full access.

## People Proto already has

Scouting keeps no people of its own. Each person is their one row in People, and a scouting record hangs off it. Add record searches members, contacts, leads, and everyone who has RSVPed, applied or registered interest, and shows each person once, matched by email. Someone's page in People has Add to Scouting too. Campus relationships use Orgs the same way.

- Nobody is brought in by themselves. Someone is added when a scout adds them.
- From a sign-up, only the name and email come over. What they wrote on the form stays there.
- Two people with the same name and no shared email are asked about, never joined. An admin can merge two records, and “asked not to be contacted” stays on whichever is kept.
- Student home accounts (PR #64) aren't one of the sources. Scouting never reads, changes or deletes them.

**Reaching out is done by hand**, from a scout's own accounts or Proto's. Scouting sends nothing to anyone it scouts. Someone who asked not to be contacted is marked on their record, and only the Head can start a new track for them.

## Wins

Checking a win and publishing it are separate, on the win's own page under Wins.

- **Verified:** a scout, the Head or an admin says how they know it happened. It shows as a small check; hover it, or tab to it, to see who checked and whether it's published. It's for the portal only, and a verified win can stay a draft for good. No existing win starts out verified. Changing who won what, where or when takes it off.
- **Published** takes three things, in this order: consent from everyone named, any one scout's approval, then an admin's or owner's final approval. The Head and admins count as scouts, but nobody gives both approvals.
- Changing what a win says starts the approvals again, and a published one has to come off the site first. Someone refusing, or changing their mind, takes it off at once.
- A nomination needs its consents recorded before it can become even a draft on the Wins page. They go along with it.

The Worker checks this wherever a win is saved: the Wins editor, the Devpost import, Discord's `/win`, the Claude tools and nominations. Wins already on the site when Scouting was first deployed stay there. **With Scouting off, none of this applies** and Wins work as before, except that nobody who said no can be published.

## Cloudflare's free plan

Built to fit it, and checked on every pull request (`npm run limits:scouting`). The limits that matter are 10 ms of CPU a request, 5 million rows read and 100,000 written a day.

- Every request used about 5 ms or less on a laptop, imports included. Cloudflare's own number shows in its dashboard once it's live.
- A busy day (15 scouts, about 1,400 requests) reads 35% of the day's rows with 300 people in Scouting, 45% with 500 and 63% with 1,000. The rest of the site shares that allowance, so look again at around 1,000.
- Files are read in the browser and saved 20 rows at a time. Reports go out 10 emails an hour. Both carry on where they stopped.
- The site still has one Cron Trigger, now hourly. The daily imports keep their 09:17 UTC run to themselves; Scouting has the other hours.

If the day's rows ever run out, the whole site's database stops answering until midnight UTC, not only Scouting. Turning Scouting off frees its share at once.

## Reports

A weekly digest and a monthly report, each with a scouts' edition and a board edition. Both are set to go to **hello@proto.boston**, and start paused. Send me a test sends one to whoever presses it, five times a day at most.

- hello@ only ever gets the board's edition: totals, with small groups left vague. If the portal's Inbox receives that address, everyone in the portal can read what arrives there, and Claude summarizes it as it does any email.
- No edition names anyone, or says what an announcement said. It gives numbers and a link to the portal.
- **Pausing stops it at once**, even halfway through a list, and nothing can be sent by hand while it's paused. Turning it on again starts with the next one due.
- Scouts and board members can be added. Each is checked again right before their email goes.
- Reports stop at 30 emails a day (Settings), and leave 15 of the provider's 100 free, after that day's list emails. Other emails the site sends aren't counted.
- Each person gets each report once, however often the job runs. If the provider's quota is used up, the rest wait for the next day. After five days a report gives up.

## How long things are kept

Admins set this under Settings, How long things are kept.

| | Starts at | Then |
|---|---|---|
| Who was invited, registered and came to an event, check-in answers, guest lists | 12 months after the event | Deleted, a few events a night |
| Archived builders and prospects | No end | Kept until an admin sets one |
| Conversations and notes | No end | Kept until an admin sets one; then the words go and the date stays |

- **An event's numbers stay** when its people go: invited, registered, attended, no-shows and returning, and every monthly total. Nothing in them says who. Someone who came before still counts as returning for the events that are left. After that nothing more can be recorded on the event.
- **Closing a record archives it.** It leaves the lists, the queue and reminders, and stays whole, with the same people able to open it. Directory has an Active and Archive switch; reopening brings a record back. An archived record is the same row with a date on it, so whatever we do with old records later starts from everything they had.
- An admin can turn the automatic clearing off, or save a copy of what's held on someone.

**Erasing someone** (admins only) removes their scouting, archived or not; their People entry, membership and sign-ups; email to and from them, linked or not; and their name on wins they'd agreed to. In email others were part of, only their address comes off. It doesn't touch a student home account, a portal sign-in or anyone else's records. It ends by saying where teammates' own words still name them.

D1 keeps 7 days of restore points on the free plan, so something cleared can come back for a week if the database is restored.

## Before the first deploy

**Merging to `main` is deploying**: the Deploy workflow applies the migrations to the live database and puts the site up, with Scouting on. So these come before the merge.

1. Run `scripts/scouting-preflight.sql` and review who has full access. They'll be able to open every scouting record.
2. Agree the privacy policy text. The current policy says we keep only what people type into our forms. It doesn't cover scouting notes, attendance or scoring, and this change leaves it as it is.
3. Apply the migrations to the preview database (`npx wrangler d1 migrations apply bu-proto-preview --remote`), push the branch to the team's repository, and try it on its preview. Previews send no email.
4. Note a D1 restore point (`npx wrangler d1 time-travel info DB`), then merge. From then on, attendance over 12 months old is cleared each night, unless an admin turns that off in Settings.
5. Give people their roles on the Roles page. Until someone is a scout or the Head, only admins and presidents can use it, and publishing a win takes two of them.
6. Turn on reports under Dashboard, Team overview, Delivery settings. Both start paused, set to hello@proto.boston.

## Rolling back

- **Anything wrong:** set `SCOUTING_ENABLED` to `"off"` and merge that, or change it on the Worker in Cloudflare (Settings, Variables) to have it off within a minute, then merge it too, since the next deploy puts back what the file says. The data stays.
- **The code:** redeploy the version before. The new tables can stay where they are.
- **Wins** go back to being published by whoever runs Wins, with no approvals.
- **One limit:** `0035` lets a contact have no email. Once someone without one exists, code from before this change can fail on them, so give them an email or remove them before going back that far.
- **A D1 restore** also undoes every sign-up since, so it's the last resort.

## Event check-in

The working plan: Luma says who registered, and each event's own Google Form says who came.

1. Directory, Engagement, pick the event, Event check-in, Open.
2. Form and helpers: paste the form's link. Its QR code appears.
3. Afterwards, Import: the form's CSV, Luma's guest list, or RSVPs from our own site. If a column isn't recognised, pick it from the list; the choice is remembered. Preview first. Importing twice is safe. Members are matched by their membership email, even if nobody had made a contact for them.
4. Settle anything under "Needs a person to decide", then close check-in.

To have answers arrive as they're sent, set a long random `CHECKIN_HOOK_SECRET` (`wrangler secret put CHECKIN_HOOK_SECRET`) and add this to the form (Extensions, Apps Script), with a trigger for On form submit. The event's code is on its check-in page.

```js
const CODE = 'the event’s code'
function onSubmit(e) {
  const answers = Object.fromEntries(e.response.getItemResponses().map((r) => [r.getItem().getTitle(), r.getResponse()]))
  UrlFetchApp.fetch('https://proto.boston/api/scouting/checkin', {
    method: 'post',
    contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + PropertiesService.getScriptProperties().getProperty('SECRET') },
    payload: JSON.stringify({ code: CODE, responseId: e.response.getId(), name: answers['Full name'] || '', email: e.response.getRespondentEmail() || answers['Email'] || '', submittedAt: e.response.getTimestamp().toISOString() }),
  })
}
```

A form can't prove someone was in the room: anyone with the link can answer it. Answers from another day are held for a person to decide.

## Uploads

Off until a private R2 bucket is bound as `SCOUT_MEDIA`. Until then, submissions link to files or Trov artifacts. Files are only ever served through a route that checks who's asking.

## Not yet confirmed

Built and tested with made-up data. These need a real check:

- The column names in Luma's guest export and Google Forms' CSV. The usual ones are guessed, and any other can be picked on the import screen, so this can wait for the first Build Night
- The Apps Script above, on a real form
- Sending reports through Resend. "Accepted" means Resend took it, not that it arrived
- R2 uploads against a real bucket
- The migrations' triggers on the live D1 (they pass on the local one)
- Trov: there's no documented way to read its tickets, so they're linked by hand. `WorkSource` in `worker/lib/scouting/trov.ts` is where a sync would go

## Still to decide

What counts as an engaged builder, the Fit Meter's criteria and weights, who reviews which opportunities, and whether archived records or notes should ever have an end. All are settings.
