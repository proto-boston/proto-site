# Proto design system

Taken from the landing page (`src/pages/Home.tsx`), which is the reference: when this file and the
landing disagree, the landing is right and this file needs fixing. It covers every public page. The
admin portal (`src/admin`) has its own styles and isn't part of it.

The tokens live in `src/index.css`, the shared pieces in `src/components/ui.module.css` and
`src/components/PageIntro.tsx`.

## The look in one paragraph

A night-blue ground, white type, and one dithered print in fixed inks. Big plain headlines in the
print's face, lined up under the logo. Real photographs, whole and unfiltered. Sections are told
apart by space and a hairline, so there are few boxes. Colour is rare and always means something.

## Type

Two faces. `--font-print` (Helvetica Neue) sets titles, headings and the names of things.
`--font-ui` (Inter) sets everything that is read or pressed.

| Role | Token | Face | Weight | Tracking | Line height |
|---|---|---|---|---|---|
| Page title, section title | `--title-size` | print | 400 | -0.015em | 1 |
| Heading inside a section, a smaller section's title | `--heading-size` | print | 400 | -0.015em | 1.05 |
| Name of a thing in a list (a win, a hackathon, a role) | `--name-size` | print | 400 | -0.015em | 1.1 |
| Lede, and a section's own link | `--lede-size` | ui | 400 | 0 | 1.45 |
| Body | `--text-size` | ui | 400 | 0 | 1.5 |
| Dates, places, labels, captions | `--small-size` | ui | 400 | 0 | 1.45 |

- Print type is always weight 400. Nothing is set at 200 or 300, and size does the work that bold
  would. Inter takes 500 for buttons, links and a label that has to stand out in a line.
- A long read (guides, legal pages, an event's write-up) sets its body at 17px and 1.65, at most 68
  characters wide, with `--heading-size` or `--name-size` headings in the print face.
- One title at `--title-size` per screen. If a page has several sections, the page's title takes it and
  the sections take `--heading-size`, unless each section fills a screen of its own as on the landing.
- No mono type, except for code and formulas. No file paths as labels (`~/proto/events`), no
  `01 02 03` numbering unless the order is the point, no all-caps labels, no small label sitting over
  a heading that already says it.

## Layout

- A page about one thing keeps the arrangement it has always had: guides and wins open on a cover
  (`components/CoverOpener.tsx`) with the side column beside the write-up; a role has its ruled rows
  and its application on a sheet. Restyle these, don't rearrange them. The same goes for the hackathon
  cards, the playbooks' contents and the Resources pages.
- The page runs the width of the screen with `--edge` at each side, the same margin the top bar
  takes, so a page's title starts exactly under the logo. `ui.page` does this.
- A page about one thing (a guide in either playbook, a win, an event, a BU program), and the
  lists of wins and of events, keep to a column in the middle of a wide screen instead: `--column` (1180px, main's page width), never
  nearer the sides than `--edge`. `ui.column` on the page does this, and `CoverPage column` for a
  page that opens on a cover. A cover or a strip of photos still runs the width of the screen, and
  what it holds starts on the column (`--inset`).
- Text never runs the full width: ledes stop at 54 characters, body at 68. Spread a wide section left
  and right (title left, text or action against the right margin) and don't leave one side empty.
- Between sections: `--section-y`. Under a section's heading: `--head-gap`. A heading and its "All …"
  link share one line, the link against the right margin (`ui.sectionHead`).
- Anything that sticks or lands at the top of the screen clears the top bar: `--bar-clear` and some air.
- Phones: one column, `--edge` at the sides, no sideways scrolling at 360px.

## Surfaces and shape

- Content stands straight on the ground. A list is rows with a 1px `--rule` between them, not cards.
- A panel (`ui.panel`) is for something you fill in or that has to stand apart from the field, such as
  a form. Never a panel inside a panel, and no new grids of identical cards.
- Pictures in a wall or running to the edge have square corners. One picture set beside text takes
  `--radius-media`. Panels and inputs' boxes take `--radius`, small things `--radius-sm`, and buttons
  are full pills. No other corner sizes.
- No gradients as decoration, no glows behind text, no glass. Frosted glass belongs to the top bar.

## Colour

- Ground `--harbor`, text `--ink`, second-level text `--ink-soft`. `--ink-dim` is for large or
  unimportant text only, never for something a visitor has to read at `--small-size`.
- Hues say what a thing is, the same everywhere: `sky` weekly (build night, Start), `iris` monthly
  (firesides, trips, Build), `rose` the big ones (demo night, wins, Launch). Set `data-hue`, read `--hue`.
- `--act` (iris) is for acting: a pressed button, the rule under a link, a focus ring. `--sun` is for
  what's yours: the idea or answer you type, the cursor. `--amber` is "not yet".
  `--coral` is an error. Nothing else is coloured.

## Pictures

- Real photos and real screenshots, whole and unfiltered, in their own shape where possible. A
  picture that fails to load is replaced by the thing's name in print type on a flat ink (`--sun-deep`
  or `--navy`), never by a broken image or a grey box. `components/Picture.tsx` does all of this.
- The dithered field is the site's one illustration: at the top of a page, or as a scene of its own.
  Never put it over photos or behind small text.
- A list of things with pictures shows them once. Don't follow one wall of images with another; the
  next list is names, with one picture that changes.

## Controls

- One main button per screen: `ui.primary`, a white pill, at least 44px tall. Second actions are
  `ui.textLink` (underlined) and only rarely `ui.secondary`.
- The whole row or picture is the link, and its name is what it reads as.
- Form fields are a label, a line and a large answer, like the landing's question. No boxes inside boxes.
- Every control has a hover, a `:focus-visible` outline in `--frost`, and a 44px target on phones.

## Motion

- A section rises into place once (`data-reveal="rise"` inside `useReveal`), in under a second.
  Nothing loops, bounces or drops in, and nothing moves that the visitor didn't scroll to or point at,
  apart from the field.
- Changes follow the scroll or the pointer and are slow and smooth (0.35 to 0.9s, `--ease-out`).
- Under `prefers-reduced-motion` everything shows finished and still.

## Words

Plain, specific and spoken. Real days, places and names in place of adjectives. Never "club", "CS",
"microgrant" or "hack night", and no em dashes. Don't claim anything official with BU.

## Checklist for a page

1. The title starts under the logo, in the print face at 400.
2. Only the six type roles above are used; nothing at weight 200 or 300.
3. No cards, panels or boxes that a hairline or space could replace.
4. Every colour means what the colour section says.
5. Photos are plain, and the page still works when one is missing.
6. Both sides of a wide screen are used; nothing scrolls sideways at 360px.
7. One main button per screen, 44px targets, visible focus, readable contrast (4.5:1 for small text).
8. Nothing moves under reduced motion.

## The student home

The pages under `/home`, once someone's signed in, are a tool people come back to, so they have a frame of their own. They use the site's palette, type and buttons, and differ from the rest of the site in these ways:

- **Type is a small fixed scale**, set on the frame: 38px for the page's title (30px on a phone), 28px for a person's name, 20px for a part of it (22px on a profile), 16px to read, 14px for notes. The dashboard's countdown is the one figure set larger. It doesn't grow with the window. Every heading and the sidebar are in title case ("My Profile", "Later Events"); everything else is in sentence case.
- **Fields are the site's, smaller** (`.box`): an answer on a line, 44px high and 16px, the label above in 14px. A long answer gets a box. A dropdown's list is as wide as its field and the same 16px (`.menu`). One that isn't in a form, picking what a page shows, is only as wide as its words. No helper text under them: a limit or "optional" goes in the label, and written answers count their characters beside it (`38/240`), in amber near the end. Line breaks someone types are kept wherever it's shown.
- **A sidebar, no top bar or footer** (`src/student/Shell.tsx`). Home, Events and the Protoverse; then, under *Platform*, How It Works, Directory and My Profile; your picture, your name and the way out at its foot. It's the same on every page and never folds down to icons. Under 760px the same list opens from *Menu*. The sign-in page, `/home/sign-in`, is one of the site's own pages and keeps the bar.
- **Setting up** (`src/student/Setup.tsx`) is three steps, each its own page with the steps over it: Profile, Hackathons, Social. A page has one main button. Until all three are done, an amber bar on every other page says what's next, and it's the only one there: what Proto has hidden or taken down uses the same bar.
- **The dashboard** (`src/student/Dashboard.tsx`) shows nine things on, in three sizes: one, then three, then five. Nothing is there twice.
  - **One: your next hackathon**, on a raised panel with your team beside it. Its figure is a countdown, days to seconds, each part in a place of its own so nothing shifts as it ticks. Under it is the agenda, as stops on a line: apply, decision, team, build night, the big day. A stop behind you is sun with a tick, the one to do next has the trolley from the street above, and the rest are hollow. Turned down, the decision's stop has a cross and the line ends there. A dropdown at the panel's far side has the next three they've applied to, and says where each application stands. It opens on the first of them. Going to none, it's the next there is, with *I'm Going* in place of the agenda.
  - **Three: the next major events**, by picture, with the date as a day off a calendar. Major is every hackathon, and any event that isn't a weekly build night.
  - **Five: later events**, by smaller picture, of every kind or one. `src/student/agenda.ts` decides what goes where.
- **Events is where hackathons are selected.** Each hackathon's row ends in one column: *Select*, or else *Selected*, *I've applied* and *Remove*. On a phone that goes under the words. Filters are the kind (tabs) and the month (a dropdown that lists only months with something in them), so a full year stays short.
- **Covers** (`src/student/covers.ts`) stand in where an event has no picture: a night scene in the same squares, inks and dither as the street, about 96 squares across, standing on the river and given back by it. There's one for each kind of night (a crane setting a floor, a bench under a lamp, a fire, the trolley at its stop), and each hackathon has a city of its own, made from its name, around one of five landmarks. They hold still. A photo or a logo from the portal replaces one. They're the one place the home has illustration.
- **An announcement** is a bar over the page's name, outlined in iris, with its picture, its title, *Read More* and a way to close it. There's only ever one, the newest (`src/student/News.tsx`). After a hackathon you went to, the bar asks whether you won anything instead, with its two answers as buttons (`src/student/Result.tsx`). *Read More*, there and in the inbox, opens all of it in a dialog, with its link as the one button at the end.
- **The inbox** (`src/student/Inbox.tsx`) is a page of its own, behind a mail icon at the right of the dashboard's head: invites, then answers and thanks from the Protoverse (`src/student/VerseList.tsx`), then announcements, a panel each. Every panel has the same three columns: who it's from, what it says, and what to do, as buttons of one size in one order (`src/student/inbox.module.css`). While an invite waits, the icon opens out to say who asked last. Its dot pings four times, then stays until every invite is answered and everything else read.
- **People are a grid of square cards**, the one place lists of names aren't rows. A picture, or initials; a badge in its corner; then name, the face for their pace, year, major and interests, and nothing more, so a row of them lines up. Why someone fits you is in their profile. A dropdown at the top picks the hackathon. Beside the search are three buttons: *Past Teammates*, which leaves only people you've been on a team with, by hackathon, each with a button to invite them (`src/student/Before.tsx`); *Auto-Suggest*; and *Show Filters*. The filters are a row of dropdowns (`src/student/FilterMenu.tsx`), with the order at the end of it. They're away while Auto-Suggest is on, and opening them turns it off. Under it, the count and what's picked, each to take off by itself.
- **Badges:** sky with a number is how many people they're after, grey is none, amber is waiting for an answer, sun is yours (a teammate, or someone who asked you).
- **Faces** (`src/student/faces.tsx`) say how hard someone goes at a hackathon: sun with a wink for Up for Anything, sky and smiling for Mild, iris and level for Medium, rose and on fire for All In. They're drawn here, never emoji, and wherever there's room the name is beside them.
- **A profile** (`src/student/ProfileSheet.tsx`) is two columns. Down the left is who they are: their picture, their name, a line each for pronouns, major and year, what you can do, their pace and team, an icon for each place to reach them (never a username; Discord's copies it) and their teammates. Only pace and team have labels, because only they need them. Beside it is what they say, most useful first: about them, why you'd fit, skills beside interests, who they want beside what they hope for, and what they've made. The space does the grouping: 16px from a heading to what's under it, then 36px, a rule and 36px to the next row. Check it with every field at its limit (`LIMITS` in `shared/match.ts`), not only with short answers. It has four sizes with one job each (28px the name, 22px a heading, 16px to read, 14px a label) and two inks, the softer one for labels only; colour is kept for their pace and what needs an answer. What they've made (`src/student/Projects.tsx`) is up to five links, two across: a small picture, the name, and whose site it's on, the whole row opening it. One without a picture gets a small city of its own, from the covers. Someone else's opens over the directory, with *Report* at its foot; your own is the same sheet on My Profile. On a phone the picture is beside the name and the rest goes under it.
- **Accolades** (`src/student/Accolades.tsx`) are the prizes they've won, a seal each: the hackathon's own icon on cream, in a rippled edge that's sun for first, white for second, amber for third and iris for any other prize. A trophy stands in for an icon that's missing. Beside it are the prize and the hackathon. Six show, then a button for the rest.
- **The form for it** (`src/student/ProfileForm.tsx`) is in titled parts, a rule between them, with the card it makes beside it (`src/student/ProfilePreview.tsx`): the one raised panel on the page, keeping up as you type. Under 1200px it comes after the form. The buttons stay at the foot of the window, and say when something isn't saved yet.
- **"Team:" and a row of people** is a team's size: filled for each member, hollow for each open place. Never "room for 2". The *Spots Left* filter draws its choices with the same hollow people.
- **A link in text is iris** (`--link`, set on the frame), over its rule, so it reads apart from the words round it. The rest of the site keeps links in ink.
- **What moves under a hand:** a button gives to 0.96 as it's pressed, over 150ms (`--press`, set on the frame), and a menu comes down 4px as it opens. Tabs, rows and links answer at once. Hover styles are only for a pointer that can hover, so nothing stays lit after a tap.
- **The street** (`src/student/skyline.ts`) is the picture behind a page's head only. It moves the way a street does at night: a trolley goes by, headlights pass, windows go on and off, the river sways. It fades out to the left, under the title, and everything below stands on plain harbor. It holds still for anyone who asks for less motion.
