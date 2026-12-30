# Proto student platform, first iteration

This is the specification for the signed-in part of proto.boston, under `/home`. It comes from the
three low-fidelity wireframes (account setup, profile card and onboarding, home dashboard) and an
interview on 2026-12-29. It replaces the parts of the current student home that it describes.

**Status words.** *Decided* means the product owner chose it. *Default* means the build picked it
because nobody had a preference, and it is cheap to change.

## 1. Purpose

A BU student signs in with Google, says who they are, says which hackathons they are going to, and
finds teammates. The platform then shows them what is coming next. The Proto board uses the same
platform to reach those students with announcements.

### Words used here

| Word | Meaning |
| --- | --- |
| Profile | What a student says about themselves. One per student, the same at every hackathon. |
| Draft | A saved profile that has never been published. Only its owner sees it. |
| Published | Other signed-in students can see the profile. |
| Going | The student ticked a hackathon. This puts their published profile in its directory. |
| Pace | How competitive the student is: Up for Anything, Mild, Medium or All In. |
| Portal | The board's own tool at `/admin`. |

## 2. First visit

Setup has three steps, shown as a checked list: **Profile, Pace, Social**.

1. A student signs in with Google. With nothing saved, `/home` sends them to setup.
2. **Profile.** They fill it in, then *Preview Profile*, *Publish Profile* or *Save as Draft*.
3. **Pace.** They pick a pace, how many teammates they want, and who they are looking for.
4. **Social.** *Join Our Discord* opens the invite and completes the step. *I'm Already In* and
   *Skip for Now* also let them continue. Nothing checks whether they joined.
5. They arrive on Events, filtered to hackathons, to select theirs.

### What is locked (decided)

| State | Can look at | Cannot do |
| --- | --- | --- |
| Nothing saved | Setup only | Anything else |
| Draft | Home, Events, Directory, How It Works | Appear in a directory, mark themselves going, send or answer invites |
| Published | Everything | Nothing is locked |

A draft shows a bar at the top of every page with what is left and a button back to setup. The
server enforces every row of this table. The pages only explain it.

## 3. The profile

| Part | Field | Rule |
| --- | --- | --- |
| About You | Preferred name | Required. Filled in with their Google first name. Others see exactly what is typed. |
| | Headshot | Required, and must be uploaded. The Google picture does not count. |
| | Pronouns | Optional |
| | Year, Major | Required (default: they were required before) |
| | Introduce yourself | Required, 200 characters |
| Skills & Interests | Top 3 strongest skills | At least one, 50 characters each, in order |
| | Interests | 1 to 5, from the existing list of 14 |
| | What are you hoping to get out of Proto? | Optional, 200 characters |
| Projects | Devpost | Optional. Connecting it brings its projects and wins |
| | Up to 5 projects | Link and name needed, picture optional |
| Accolades | Wins | Filled in from Devpost and from Proto's own wins. Others can be added |
| Contact | Discord, Instagram, X, GitHub, LinkedIn | All optional |

- **Pictures:** JPEG, PNG or WebP, and HEIC where the browser can read it. The page makes each one
  smaller before sending it. That also removes where and when it was taken.
- **Draft:** any field may be empty. Limits still apply.
- **After publishing:** there is one *Save Changes* button, and changes are live at once. A
  published profile cannot be saved without its required fields.
- **Removed:** "Why I'm going" and "My idea", which were asked for each hackathon.

### The card

The card opens over the directory, with a close button. It has two columns, and one on a phone.

- **Left, who they are:** headshot, name, then pronouns, major and year on a line each. Under those:
  *Send Invite*, pace and team, an icon for each contact, teammates. Usernames are not shown. The
  Discord icon copies the username, because Discord has no page to open.
- **Right, what they say, most useful first:** introduction, why they fit you, numbered skills beside
  interests, who they are looking for beside what they hope to get out of Proto, projects, accolades. A line
  separates each row.
- **Text:** four sizes (name, heading, reading, label) and two colours. Every part has the same heading.
  The layout is checked with every field at its limit.
- **Projects** are links: a small picture, the name and the site it is on. Clicking one opens it.
- **Accolades** are badges, one for each prize, made from the hackathon's icon. The edge has a colour
  for first, second, third or any other prize.

### Where projects and accolades come from

No job runs on a schedule.

| Source | What it gives | When |
| --- | --- | --- |
| Devpost's hackathon list, its only open API | Hackathon names, icons and dates | When a win needs its icon, and while someone types a hackathon's name |
| Wins on Proto's site | A win for each student whose Devpost profile is on the team | When they connect Devpost, and when they open Home |
| Home's question after a hackathon ends | What the team won, on every teammate's card | From the day after it ends, for 90 days or until one teammate answers |
| Their Devpost pages | Projects, and the prizes on them | When they connect, and when they press *Check for New Wins* |
| The page behind a pasted link | The project's name and picture | When they add it |

Devpost has no API for a person's projects or prizes, and in December 2026 it refuses automated reads
of those pages. The site does not try to get around that. The profile stays connected, the form says
what happened, and the student can add projects and wins. If Devpost gives Proto access, the reading
part starts to work without other changes.
- A small *Report* button is at the foot.

## 4. Pace and matching

- **One pace for everything (decided).** It belongs to the profile, not to a hackathon.
- Similar paces go together. **Up for Anything fits everyone**, a little below an exact match.

| Pair | Points, out of 45 |
| --- | --- |
| Same pace | 45 |
| Either one is Up for Anything | 36 |
| One step apart (Mild and Medium, Medium and All In) | 17 |
| Mild and All In | 0 |

The other 55 points stay as they are: jobs they can do that you cannot (35), and subjects you share
(20). Students are shown reasons, never the number.

The four faces are drawn for Proto. They are not emoji, so they look the same on every device.

## 5. Navigation

The sidebar is the same on every page. On a phone it opens from *Menu*.

- Home, Events
- **Platform:** How It Works, Directory, My Profile
- At the foot: headshot, name, and a sign-out button

This replaces the group of links for each hackathon.

## 6. Home

From the top:

1. **Announcement banner**, when there is one: picture, title, *Read More*, and a close button.
2. **"Welcome, Name"**, with the mail icon at the right.
3. **"PennApps is in"**, over a live countdown: days, hours, minutes and seconds. A dropdown picks
   from the next three the student has applied to, by name. It opens on the first of them, and is hidden
   with only one. *Website* opens the hackathon's own site.
4. **Agenda:** Apply, Decision, Team, Build Night, The Big Day.
5. **Team Roster**, with "10 people looking for a team" and *Find Teammates*.
6. **Next 3 Major Events:** picture, name, date, a short text. Major means every hackathon, and
   every event that is not a weekly build night.
7. **Later Events:** the next five after those, with All, Hackathons and Events. Build nights
   can appear here. Each choice shows the next five of that kind.

That is nine in total: one, three and five. Events the student is not going to are included. *See
all events* opens the Events page.

- **Going to nothing:** the top shows the next hackathon with *I'm Going* in place of the agenda.
- **No picture:** a pixel night scene in the style of the page background, different for each kind of event. A
  photo or logo added by the board replaces it.

## 7. Events

`/home/events` lists every upcoming hackathon and event by month, with All, Hackathons and Events.
A dropdown narrows it to one month. This is where a student selects hackathons: each has *Select*, then
*I've applied* and *Remove*. An event keeps its RSVP. Each one opens as it does on the rest of the
site: its own page, Luma, or the hackathon's site.

## 8. Directory

One page, with *Select Another Hackathon* across from the hackathon's name, open on the student's next hackathon. A student who is
not going has *I'm Going* here. Changing that, and saying they have applied, is on Events. The pace filter has the four new choices.

Leaving a hackathon withdraws open invites. A student on a team leaves the team first.

**Filters** are behind *Show Filters*, and put away while Auto-Suggest is on. Opening them turns it
off. *Order By* has year, major and name.

**Past Teammates** is a filter that leaves only the people a student was on a team with at hackathons that are over, by
hackathon, latest first, and each person once.

- Someone who is going can be invited in one click. Someone who is not can be asked to join, and
  saying yes marks them going.
- The whole old team can be invited at once while there is room for all of them. The student's own
  number of teammates for that hackathon goes up to fit.
- Everyone still has to accept. Unpublished, taken down and hidden cards are not listed.

## 9. Mail

`/home/inbox` has invites first, then announcements, newest first. Each is a panel on the same three
columns: who it is from, what it says, and *Accept*, *Decline* and *See Their Card*. The red dot shows while an
invite is unanswered or an announcement is unread.

## 10. Announcements

- **Who writes:** the board, in the portal. Title and text, with an optional picture, link and end
  date.
- **Who receives:** every student with an account, or only those going to one hackathon.
- **Email:** *Also email it* is off by default. The confirmation says how many people it goes to.
- **Read More**, on the banner and in the inbox, opens the whole announcement in a pop-up, with its
  link as a button at the end. The inbox shows only how each one starts.
- **The banner** shows the newest unread one. It goes when the student closes it or the
  pop-up, a newer one is sent, or its end date passes. It is in the mail page from the start.

## 11. Reports and takedown

A student reports a card with a reason and an optional note. The report goes to a list in the
portal. From there the board can hide one picture, or unpublish the whole profile. The student sees
that it was taken down and can write to Proto. The person who reported is never shown to them.

## 12. How It Works

One short page: publish a profile, pick hackathons, find teammates, go to build night, compete. It
ends with links to the existing guides on first hackathons and teams.

## 13. What changes in the code

| Area | Change |
| --- | --- |
| `students` | Add pace, teammates wanted, who they want, hopes, Instagram, X, when it was published, which setup steps are done, whether it was taken down |
| `hackathon_entries` | Remove goal, building, why and wants. Teammates wanted becomes an optional exception to the profile's number |
| New tables | Projects, projects on Devpost, awards, announcements, announcements read, reports |
| Pages | New: setup, Events, How It Works. Rebuilt: Home, Directory's head, card, profile form, sidebar, mail |
| Portal | New: Announcements, Student Reports |

Deleting an account deletes its projects, pictures, reads and reports about it.

**Build order**, one commit for each: data and API; setup; card and profile; sidebar, Events and How
It Works; Home; Directory; announcements and mail; reports and takedown.

## 14. Risks

- **Setup is long.** Requiring a headshot will lose some students on the first visit. Drafts and the
  "what is left" list are the answer. Watch how many drafts are never published.
- **Pictures are stored in the database.** Each student can store six. At about 300 KB each, 1,000
  students is about 1.8 GB, and D1 allows 10 GB for one database. Move them to R2 before that matters.
- **Wins are partly on trust.** One read from Devpost or from Proto's site links to where it can be
  checked. One that a student typed has no link. Anyone can connect any public Devpost profile that
  nobody has connected yet, so a false one is a matter for *Report*.
- **The Discord step is trust only.** The check mark does not prove someone joined.
- **Merging deploys.** A merge to `main` publishes the site and runs the migrations.

## 15. Not in this version

The page where a team plans its weekend, linking a Discord account, a gallery of everybody's
projects, a Waitlisted answer, and announcements copied from Discord.

## 16. Done when

1. A new student can go from Google sign-in to Home, and can stop and return at any step.
2. A draft cannot be found, invited, or used to invite, including by calling the API directly.
3. Home shows one, three and five without repeating an event.
4. Changing pace on the profile changes it in every directory.
5. An announcement to one hackathon reaches only students going to it.
6. A picture the board hides is gone for everyone at once.
7. Every page works at 360px wide, by keyboard, and with reduced motion.
8. Type check, lint, build and all tests pass.
