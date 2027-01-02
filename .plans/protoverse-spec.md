# Protoverse

The Protoverse is a world of pixel people on proto.boston. Each person is a student, and each one
carries what they are building. Visitors walk through the crowd, read what people say, and watch the
crowd regroup around a topic. It is also a small forum: the same posts, as a list. What each of the two is for, and
what to build next, is in [protoverse-map-and-forum.md](protoverse-map-and-forum.md).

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
| Card | A project's picture with its name, upvotes and comments on it. It pops up over the people who make it. |
| Billboard | The large screen at the upper left. It goes through the five newest projects. |
| Field | The floor everyone walks on. It has no edge: it runs on into the streets of a dark city. |
| Place | Where one group has gathered, such as everyone building for health. |
| Hot | Said of a project that is gaining upvotes and comments this week. |
| Light | A small drifting light. Each one is somebody watching without an account. |
| Post | Something a student wrote or drew. A person carries their latest one. |
| Resident | A person whose student is not online. The world moves them. |
| Live person | A person whose student is online now and moves them. |

## 2. What was decided

| Question | Decision |
| --- | --- |
| Who is really there | Both. Live people move live and have a marker. Everyone else is a resident. |
| Camera | Fixed diagonal view with no perspective, over a 3D world drawn at a low resolution. |
| Setting | One open plaza of cubes that runs on into a city, in Proto's colors. No islands, no water and no round edge. |
| Characters | Made automatically for everyone. A small editor changes them. |
| Forum | One system with two views. A post in the list is what a person says in the world. |
| What people post | Project updates, questions and help wanted, pixel drawings, and open talk. |
| When a post shows | To everyone right away. |
| Who can watch | Anyone. Taking part needs sign-in. |
| Who the public sees | Every published student, unless they turn it off. |
| Together, live | Wave and react, look at a project together, short speech bubbles. |
| Upvotes | Counted, and shown on every card. What gains them this week lights up. |
| The standout | The crowd rearranges itself. |
| Phones | Not considered in this version. |
| Name | Protoverse. |
| Where it is built | A pull request of its own, on top of the student home. |

## 3. The world

### The field

- **The floor** is 240 by 240 cubes. Paving, terraces a step or three high and sunken courts run from
  the middle out between the buildings of a dark city. People can follow them there. Nothing marks an
  edge, and nothing is written on the ground.
- **Most people walk about.** They stop to look at what others are making, talk in passing, and move on.
- **Some have gathered, and always for a reason:** they make the same project, or one that plenty of
  people like or are talking about. They stand in a circle and talk. There are no tables and no paths.
- **The billboard** stands at the upper left, on the line of the diagonal. It shows the five newest
  projects, six seconds each, with their pictures, names and makers. Clicking it opens the one that's up.
- **The plane** is parked to the left of the billboard and boards for the next hackathon that anyone here
  is going to. The board over it counts down the days, hours, minutes and seconds, and says how many are
  going and how many of them have applied. The people in its line are nobody in particular, so the line
  never says who is going. With nobody going there is no line. Clicking the plane gathers the crowd by
  who is going, or takes a visitor to the site's hackathons.
- **Cards** pop up over the people who make a project. At most three are up at once, or two in a narrow
  window, well apart, for 20 to 30 seconds each. One stays for as long as the pointer is on it.
- **Lights** drift over the field and leave a short trail. There is one for each person watching without
  an account, up to forty, and a few always. They turn slowly toward your person as you walk.

Buildings are solid. The page works out where each cube starts and where it is going, once for each
change, and hands that to the graphics card as one small picture. The same formula runs in the page, so
feet always meet the floor.

### Hot projects

A project's heat is this week's upvotes, plus two for each comment this week. It fades as the week
passes, so nobody holds the light forever. Upvotes from longer ago still count on the card.

| Heat | From | What it looks like |
| --- | --- | --- |
| 1 | 5 | A pool of light on the floor and a soft one standing over the group. |
| 2 | 10 | Brighter, with sparks going round them. |
| 3 | 20 | Gold, with a firework every few seconds. |

At most six projects are hot at once, and at most two at the top. They stand nearest to where you come
in, more people walk over to them, their makers cheer and dance, and their cards have a yellow frame.
An upvote or a comment on any project sets off one firework over its people. With less motion asked
for, the light stays and nothing moves.

### Camera

1. The world is 3D, and the camera has no perspective. Far people are as big as near ones.
2. The page draws the world into a small picture, then enlarges it by a whole number. Every pixel
   stays square.
3. Zoom changes that whole number. Zoomed out shows the whole crowd in fine pixels. Zoomed in shows
   one person in large ones.
4. The camera moves in whole small pixels, and the leftover fraction moves the enlarged picture.
   Without this the ground would shimmer as you walk.

### People

- A person is a 3D figure, not a sprite: about 26 rounded shapes on a skeleton of joints, drawn about
  38 pixels tall. For each pixel the graphics card works out where the line of sight meets each shape,
  so a person is solid from every side and there is no picture of them anywhere.
- They have faces that change, hair and clothes with thickness, and hold real things: a laptop, a
  soldering iron, a sketchbook, a phone.
- Movement is a set of poses the card blends between. Legs go by distance walked, so feet do not slide.
- They never stand inside each other. Each one steers around its neighbors.

### Light

The world is drawn in three passes. The first finds what the light reaches, for shadows. The second
draws what everything is, without any light. The third lights every pixel once: a main light in steps,
a cool edge along the top left of each person, color from the billboard and the lit places onto
the people near them, and people faintly mirrored in the glass floor. Distance fades to a cool fog.

## 4. The crowd rearranges itself (the standout)

1. The visitor picks a way to group, or types a word.
   - **Projects:** teams stand together, and everyone else walks about. This is how it opens.
   - **Interests:** one place for each interest.
   - **Hackathons:** one place for each hackathon people are going to.
   - **Search:** people who match gather in one bright place. Everyone else stays back and dims.
2. The field changes round the new places.
3. Everyone walks to their new place, each at their own pace, around each other.
4. A label stands over each place with its name.

Someone in several groups stands in the one with the fewest people, so no place is empty while
another is crowded. *Default.*

Nobody jumps across the map, except for a visitor who asked for less motion. For them the crowd fades
out and back in at its new places.

### What a place is for

Grouping answers "who shares this with me?". Stepping into one answers "what do we do now?".
Choose one, by its label or its signpost, and three things happen:

1. **Everyone it's about comes.** The first grouping puts a person in one place. Stepping into AI
   brings everybody into AI, wherever they were standing. The rest stand back and dim.
2. **They sort themselves by what they need**, into smaller places.
3. **Its board opens** beside the world, with one suggested next step for you, then its people and
   posts.

| Place | How it sorts itself | What you can do there |
| --- | --- | --- |
| An interest | One circle for each open question, with whoever has answered standing by the person who asked. Then those building something, and those looking for something to join. | Answer a question, ask one that goes to everyone here, or see their projects. |
| A hackathon | One for each team, with a lit square on the ground for each open spot. Then those looking for a team. | Stand on a lit square, or choose a person, to ask to team up. It is the same request as in the Directory. |
| A project | Its team, and the people who have given it feedback. | Open it, upvote it, or give feedback. |
| A search | Everyone who matches. | Ask them all one question. |

The suggested next step is worked out from what is there, in this order.

- **An interest:** your own question has answers to read; somebody has a question nobody has answered;
  ask one of your own.
- **A hackathon:** say you're going; ask the person or team that adds the most to yours; see your team.

*Back* returns everyone to the places they came from.

### Signs of what's happening

The world shows the state of things, so looking at it is useful and not only pretty.

- A person with an open question holds up a sign until it is solved.
- A lit square is an open spot on a team.
- Light and sparks over a group mean people are upvoting and commenting on it this week.
- What someone does with their hands comes from their interests: soldering for hardware, sketching for
  design, a controller for games, a laptop for most others.
- Two people near each other turn to each other and talk.

## 5. What makes it fun

*Default*, from research into the Wii U plaza and worlds like it.

- **It opens with a show.** The crowd holds up cards and spells PROTO, like a stadium. The ground
  shakes once and everyone walks off. Any key or click skips it.
- **Jumping.** Space makes your person jump. The landing sends a ripple through the ground, which
  bounces everyone it passes. Some of the people near you jump along, and everyone hops up a high step.
- **Vaulting.** Low walls stand here and there on the plaza, clear of every gathering. Whoever walks or
  runs at one puts a hand on it and swings over, you and the crowd alike. Jump early enough and you sail
  over it without touching it.
- **Signposts.** At the edge of the page, a small sign points to each place you can't see. Clicking
  it takes you there.
- **They have lives.** People work on what they're into, and it goes well or badly: a cheer and some
  claps, or a hand over the face. They stroll, walk over to someone to talk, and part with a high five.
- **They notice you.** Someone you point at stops, turns to you and waves. Someone with an open
  question beckons as you come near. Run into someone and they jump.
- **They answer you.** Wave and the people near you wave back. Dance and some of them join in.
- **What you do shows.** Post a question and the people who know the topic turn and put a hand up.
  Answer one and your person walks over to whoever asked. When it is solved, both of them cheer.

## 6. Looking and moving

| Input | What happens |
| --- | --- |
| W A S D or arrow keys | Your person walks. The camera follows. |
| Pointer over a person | They stop, turn to you and show their bubble: name, project, latest post. |
| Click a person, a card or the billboard | A panel opens with the project, its link, its posts and its upvotes. |
| Click a card's arrow | Upvotes it there. |
| Click the plane or its board | The crowd gathers by who is going to that hackathon. A visitor goes to the site's hackathons. |
| Click the ground | Your person walks there. |
| Space | Your person jumps. |
| Walk at a low wall | Your person vaults it. |
| Drag | The camera moves away from your person. Walking brings it back. |
| Wheel, or the + and - buttons | Zoom. |
| Tab | Goes through the people nearest the middle, so the world works without a pointer. |

Visitors who are not signed in control the camera and have no person.

## 7. Posts and the forum

- A post has a kind, up to 280 characters, and optionally one drawing.
- **Update:** tied to one of the student's linked projects.
- **Question:** has one to three topics, so the right people see it. The person holds up a sign. The
  author can mark it solved and thank whoever helped.
- **Drawing:** 48 by 32 squares, in Proto's inks. It shows in the bubble at full size.
- **Open talk:** any topic.
- Replies are one level deep. A reply shows in both views, and as news in Mail.
- A student who has not posted carries their newest project.

### How someone uses it

The forum opens beside the world, never instead of it. Choosing a post moves the camera to its author.

1. **Arrive.** The crowd spells PROTO and walks off to its projects.
2. **See what needs you.** *For You* lists at most five things: answers to your questions, questions
   on your topics that nobody has answered, people still looking for a team at a hackathon you are
   going to, and your first post if you have not made one.
3. **Do it there.** Answer, ask, upvote or ask to team up, without leaving the world.
4. **See it happen.** Your person walks over, and the people it was for react.
5. **Hear back.** An answer or a thank you comes to Mail, with a link straight to the post.

Every post, project and place has its own address, so any of them can be sent to someone.

A visitor who is not signed in can read all of it. Trying to take part offers sign-in and comes back
to the same place.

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
never see a last name, headshot, year, major, contact links, pace, team, or which hackathons someone is
going to, so they have no Hackathons view. The plane tells them the next hackathon and how many are
going and have applied, as numbers only, and leaves the numbers out when fewer than five are going. While a student is live, visitors see them move and speak.
They are told where a live student stands only when it is beside a public project or an interest.
Anywhere else, such as in a team or at a hackathon, that student stays at their own place on the
visitor's screen. The server leaves the detail out, so it cannot be read from the connection either.

Signing out, being stopped by the board or going out of public view ends a live connection at once.
One network can hold at most 60 of the 250 places to watch from, and students have 300 of their own.

*Show me in the public Protoverse* is on by default. Setup says so, with the switch beside it, and the
privacy notice says so too. Off means only signed-in students see them. The student home is not live
yet, so nobody has signed up under a different promise.

## 10. How it is built

| Part | Choice | Why |
| --- | --- | --- |
| Drawing | WebGL2 directly, with no 3D library or game engine | Every shader is our own, so a library would only add weight. |
| Field | One instanced mesh, heights in the vertex shader, only the cubes in view | Fifty-seven thousand cubes, buildings included, in one draw call. |
| People | Shapes on a skeleton, met by the line of sight in the shader | Solid from any angle, and a thousand people in one draw call. |
| Light | Shadows, then what everything is, then the light | Each pixel is lit once, however many people overlap. |
| Crowd | Steering in the page over a grid of neighbors, at a fixed 30 steps a second | The same crowd on every screen, and it can be tested without one. |
| Cards, bubbles, billboard, plane, panel | Ordinary HTML over or behind the world | Sharp text, and screen readers can read it. |
| Live | One Cloudflare Durable Object, a small server that holds everyone's open connection | Keeps one shared room. It sleeps when nobody is sending. |
| Posts | Tables in the D1 database the site already uses | One place for data. |

**Targets.** 60 frames a second with 1,000 people on an ordinary laptop, and never below 30. When it
is slower than 40 for a few seconds, the world first leaves out shadows and the mirrored floor, and
then the glow. It tries them again later. It stops when the tab is hidden.

**Without WebGL,** or if the world fails to start, the page shows the forum list.

## 11. Order of work

1. **World and crowd, with example people.** Ground, camera, people, cards, walking,
   regrouping, search. Judged and filmed before anything else is built.
2. **Real students, posts and the forum.** Tables, the list, the panel, upvotes, reports, the switch
   for the public view.
3. **The character editor and drawings.**
4. **Live people.** The room, reactions, looking together, speech bubbles.

Example people are only for step 1. They must be gone before this is merged.

## 12. Not in this version

Phones, sound, private messages, following people, notifications outside the inbox, a replay of a past
hackathon, and voice.

## 13. Step 1 is done when

- Choosing Interests moves everyone to a new place on foot, and the field follows.
- Typing a word gathers the people who match.
- Two people never stand in the same place once they have arrived.
- The picture does not shimmer while walking.
- It holds 60 frames a second with 1,000 people on the development laptop.
- Every action in section 6 works, by keyboard too.
- With less motion asked for, nothing slides or bobs.
