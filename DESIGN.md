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

The pages under `/home`, once someone's signed in, are a tool people come back to, so they have a frame of their own, laid out after Hack the North's hacker directory. They use the site's palette, type and buttons, and differ from the rest of the site in these ways:

- **Type is a small fixed scale**, set on the frame: 38px for the page's title (30px on a phone), 30px for a person's name, 20px for a part of it, 16px to read, 14px for notes. The dashboard's countdown is the one figure set larger. It doesn't grow with the window. Every heading and the sidebar are in title case ("Your Profile", "More to Come"); everything else is in sentence case.
- **Fields are the site's, smaller** (`.box`): an answer on a line, 44px high and 16px, the label above in 14px. A long answer gets a box. A dropdown's list is as wide as its field and the same 16px (`.menu`). No helper text under them: a limit or "optional" goes in the label, and written answers count their characters beside it (`38/240`), in amber near the end. Line breaks someone types are kept wherever it's shown.
- **A sidebar, no top bar or footer** (`src/student/Shell.tsx`). It carries the logo, every hackathon you're going to with its pages (the directory, your team and how full it is, the planning night), your profile and sign out. It's the same on every page and never folds down to icons or to one hackathon. Under 760px, where there's no side to spare, the same list opens from *Menu*. The sign-in page, `/home/sign-in`, is one of the site's own pages and keeps the bar.
- **The dashboard** (`src/student/Dashboard.tsx`) answers, from the top: how long until your next hackathon and what's left to do for it, who's going with you, what's on next, and what else there is. Each part has a shape of its own so it's never one long list. The first two are raised panels, side by side; the rest stand on the ground.
  - **The countdown** is days, hours, minutes and seconds to the start of its first day, on the reader's clock, since a hackathon's start is a day here, not a time. Under it is the way there, as stops on a line: your card, applying, the decision, your team, the planning night, the weekend. A stop behind you is sun with a tick, the one to do next has the trolley from the street above, and the rest are hollow. Turned down, the decision's stop has a cross, the line ends there, and the page opens on another hackathon from then on. Going to more than one hackathon, you pick which it shows. Without any, it's the next one you could still apply to.
  - **The next three events** are days off a calendar, side by side: what you're going to, filled up with the soonest you could go to. The date's colour is the event's hue.
  - **More to Come** is the rest by picture, or its name on a dark ink. Hackathons you can no longer apply to come last. `src/student/agenda.ts` decides what goes where.
- **The inbox** (`src/student/Inbox.tsx`) is a page of its own, behind a mail icon at the right of the dashboard's head. While an invite waits, the icon opens out to say who asked last. Its dot pings four times, then stays until every invite is answered.
- **People are a grid of square cards**, the one place lists of names aren't rows. A picture, or initials on the dark end of the goal's hue; a badge in its corner; then name, flames, year, major and experience, and nothing more, so a row of them lines up. Why someone fits you is in their profile. The filters are a row of dropdowns over them, always in sight (`src/student/FilterMenu.tsx`), with the order at the end of it. Experience is in the pills it's picked from on a profile. Under it, the count and what's picked, each to take off by itself.
- **Badges:** sky with a number is how many people they're after, grey is none, amber is waiting for an answer, sun is yours (a teammate, or someone who asked you).
- **Flames** say how hard someone's going, one to three, in the goal's hue: sky to learn, iris to experiment, rose to win.
- **A profile** (`src/student/ProfileSheet.tsx`) opens with their bio, then the line they picked and how they finished it, on a tint of iris. Then their experience, outlined in iris; their skills, numbered, in their own words; why they're here and who they're looking for. Beside it: picture, name and badge, then pronouns, year and major, always in that order and each on its own line, and links. Someone else's opens over the directory; your own is the same sheet on your profile, with *Edit profile* under it.
- **Your profile** is your card, as Hack the North has it, so there's no separate place for a card in the sidebar. Going to more than one hackathon, you pick whose card it is over it. *Edit profile* opens one form for all of it, you and your plans for that weekend, in titled parts, a rule between them, with the card it makes beside it (`src/student/ProfilePreview.tsx`): the one raised panel on the page, made of the same pieces as the directory's profile, keeping up as you type. Under 1200px it comes after the form. *Save profile* stays at the foot of the window, and says when something isn't saved yet.
- **"Team:" and a row of people** is a team's size: filled for each member, hollow for each open place. Never "room for 2". The *Spots Left* filter draws its choices with the same hollow people.
- **The street** (`src/student/skyline.ts`) is the picture behind a page's head only. It moves the way a street does at night: a trolley goes by, headlights pass, windows go on and off, the river sways. It fades out to the left, under the title, and everything below stands on plain harbor. It holds still for anyone who asks for less motion.
