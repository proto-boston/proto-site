# Protoverse

The Protoverse is a world of pixel people on proto.boston. Each person is a student, and each one
carries what they are building. Visitors walk through the crowd, read what people say, and watch the
crowd regroup around a topic. It is also a small forum: the same posts, as a list.

This spec comes from an interview on 2026-12-30.

**Status words.** *Decided* means the product owner chose it. *Default* means the build picked it
because nobody had a preference, and it is cheap to change.

## 1. Purpose

- Show at a glance what everybody at Proto is making.
- Give students a reason to post about their work, and a way to answer each other.
- Be impressive enough to film, post and explain.

The model is the Wii U's plaza, where characters gathered around the thing they were playing and
carried short messages. Two things are different here. The people are Proto's students with their own
projects, and the crowd can be asked a question and move to answer it.

### Words used here

| Word | Meaning |
| --- | --- |
| Person | A pixel character standing for one student. |
| Tile | A project's picture on a floating slab, with its people around it. |
| Island | A raised piece of ground where one group stands, such as everyone building for health. |
| Post | Something a student wrote or drew. A person carries their latest one. |
| Resident | A person whose student is not online. The world moves them. |
| Live person | A person whose student is online now and moves them. |

## 2. What was decided

| Question | Decision |
| --- | --- |
| Who is really there | Both. Live people move live and have a marker. Everyone else is a resident. |
| Camera | Fixed diagonal view with no perspective, over a 3D world drawn at a low resolution. |
| Place | Abstract, in Proto's colors. |
| Characters | Made automatically for everyone. A small editor changes them. |
| Forum | One system with two views. A post in the list is what a person says in the world. |
| What people post | Project updates, questions and help wanted, pixel drawings, and open talk. |
| When a post shows | To everyone right away. |
| Who can watch | Anyone. Taking part needs sign-in. |
| Who the public sees | Every published student, unless they turn it off. |
| Together, live | Wave and react, look at a project together, short speech bubbles. |
| Likes | They change the world. No public count. |
| The standout | The crowd rearranges itself. |
| Phones | Not considered in this version. |
| Name | Protoverse. |
| Where it is built | A pull request of its own, on top of the student home. |

## 3. The world

### Ground

The ground is a square field of about ten thousand blocks, one step apart in height. It is the dot
pattern from Proto's artwork, made solid. When the crowd regroups, blocks rise into islands and the
old islands sink. Past the last block there is only the dark.

The page works out where each block starts and where it is going, once for each change, and hands
that to the graphics card as one small picture. The card moves ten thousand blocks from it on every
frame. The same formula runs in the page, so feet always meet the ground.

### Camera

1. The world is 3D, and the camera has no perspective. Far people are as big as near ones.
2. The page draws the world into a small picture, then enlarges it by a whole number. Every pixel
   stays square.
3. Zoom changes that whole number. Zoomed out shows the whole crowd in fine pixels. Zoomed in shows
   one person in large ones.
4. The camera moves in whole small pixels, and the leftover fraction moves the enlarged picture.
   Without this the ground would shimmer as you walk.

### People

- A person is a flat sprite that always faces the camera, about 24 pixels tall.
- One sheet holds a few plain bodies in marker colors. The graphics card replaces each marker with
  that person's own skin, hair, top, trousers and shoes. So one small sheet makes everyone different,
  and a thousand people are one draw call.
- They stand, breathe, look around, walk, wave, cheer, sit and hold up a sign.
- They never stand inside each other. Each one steers around its neighbors.

### Tiles

A tile floats over the people who made the project. It shows the project's picture, or a printed
cover when there is none. A liked project's tile is brighter and floats higher.

## 4. The crowd rearranges itself (the standout)

1. The visitor picks a way to group, or types a word.
   - **Projects:** everyone stands with their team, under their tile. This is how it opens.
   - **Interests:** one island for each interest.
   - **Hackathons:** one island for each hackathon people are going to.
   - **Search:** people who match gather on one bright island. Everyone else stays back and dims.
2. The ground folds into the new islands.
3. Everyone walks to their new place, each at their own pace, around each other.
4. A label stands over each island with its name.

Someone in several groups stands in the one with the fewest people, so no island is empty while
another is crowded. *Default.*

Nobody jumps across the map, except for a visitor who asked for less motion. For them the crowd fades
out and back in at its new places.

## 5. What makes it fun

*Default*, from research into the Wii U plaza and worlds like it.

- **It opens with a show.** The crowd holds up cards and spells PROTO, like a stadium. The ground
  shakes once and everyone walks off to their projects. Any key or click skips it.
- **Jumping.** Space makes your person jump. The landing sends a ripple through the ground, which
  bounces everyone it passes.
- **Signposts.** At the edge of the page, a small sign points to each island you can't see. Clicking
  it takes you there.
- **They have lives.** People who have arrived wave, cheer, sit with a laptop and hold up their work.
- **They notice you.** Someone you point at stops, turns to you and waves.

## 6. Looking and moving

| Input | What happens |
| --- | --- |
| W A S D or arrow keys | Your person walks. The camera follows. |
| Pointer over a person | They stop, turn to you and show their bubble: name, project, latest post. |
| Click a person or a tile | A panel opens with the project, its link, its posts and the like button. |
| Click the ground | Your person walks there. |
| Space | Your person jumps. |
| Drag | The camera moves away from your person. Walking brings it back. |
| Wheel, or the + and - buttons | Zoom. |
| Tab | Goes through the people nearest the middle, so the world works without a pointer. |

Without anyone touching anything, a few bubbles open and close by themselves on people in view. At
most four are open at once, and they never cover each other. *Default.*

Visitors who are not signed in control the camera and have no person.

## 7. Posts and the forum

- A post has a kind, up to 280 characters, and optionally one picture or one drawing.
- **Update:** tied to one of the student's linked projects.
- **Question or help wanted:** the person holds up a sign. The author can mark it solved.
- **Drawing:** 48 by 32 squares, in Proto's inks. It shows in the bubble at full size.
- **Open talk:** any topic.
- Replies are one level deep. A reply shows in both views.
- The list is newest first, with a filter for the kind. Each post has *Show in the Protoverse*, which
  moves the camera to its author.
- A student who has not posted carries their newest project.

## 8. Together, live

- A live person has a marker over their head and their own movement.
- **React:** wave, cheer, laugh and point. Nothing typed, so nothing to moderate.
- **Look together:** people with the same project open see each other's faces on the panel.
- **Speech bubbles:** up to 80 characters over the head for six seconds. They are not kept as posts.
  The last ten minutes are kept on the server so a report has something to show the board.

## 9. Safety

Posts show to everyone right away, so taking one down has to be quick.

- Any signed-in student can report a post, a reply, a drawing or a speech bubble.
- Reports from three different students hide it from everyone until the board looks. *Default.*
- The board sees reports in the portal's existing Reports page, and can remove a post or stop a
  student from posting.
- Posting is limited to 10 an hour and speech to one every two seconds. *Default.*
- Speech bubbles and posts go through a short list of blocked words. *Default.*

### What the public sees

A signed-out visitor sees a student's first name, their person, projects, posts and interests. They
never see a last name, headshot, year, major, contact links, pace or team.

*Show me in the public Protoverse* is on by default. Setup says so, with the switch beside it, and the
privacy notice says so too. Off means only signed-in students see them. The student home is not live
yet, so nobody has signed up under a different promise.

## 10. How it is built

| Part | Choice | Why |
| --- | --- | --- |
| Drawing | WebGL2 directly, with no 3D library or game engine | Every shader is our own, so a library would only add weight. |
| Ground | One instanced mesh, heights in the vertex shader | Ten thousand blocks in one draw call. |
| People | One instanced mesh, one sheet, colors swapped in the shader | A thousand people in one draw call. |
| Crowd | Steering in the page over a grid of neighbors, at a fixed 30 steps a second | The same crowd on every screen, and it can be tested without one. |
| Bubbles, labels, panel | Ordinary HTML over the world | Sharp text, and screen readers can read it. |
| Live | One Cloudflare Durable Object, a small server that holds everyone's open connection | Keeps one shared room. It sleeps when nobody is sending. |
| Posts | Tables in the D1 database the site already uses | One place for data. |

**Targets.** 60 frames a second with 1,000 people on an ordinary laptop, and never below 30. When it
is slower, the world draws fewer residents before it does anything else. It stops when the tab is
hidden.

**Without WebGL,** or if the world fails to start, the page shows the forum list.

## 11. Order of work

1. **World and crowd, with example people.** Ground, camera, people, tiles, bubbles, walking,
   regrouping, search. Judged and filmed before anything else is built.
2. **Real students, posts and the forum.** Tables, the list, the panel, likes, reports, the switch
   for the public view.
3. **The character editor and drawings.**
4. **Live people.** The room, reactions, looking together, speech bubbles.

Example people are only for step 1. They must be gone before this is merged.

## 12. Not in this version

Phones, sound, private messages, following people, notifications outside the inbox, a replay of a past
hackathon, and voice.

## 13. Step 1 is done when

- Choosing Interests moves everyone to a new island on foot, and the ground follows.
- Typing a word gathers the people who match.
- Two people never stand in the same place once they have arrived.
- The picture does not shimmer while walking.
- It holds 60 frames a second with 1,000 people on the development laptop.
- Every action in section 6 works, by keyboard too.
- With less motion asked for, nothing slides or bobs.
