// NOTE: This privacy policy and these terms are a plain-language draft written from what the code
// actually does. They are not legal advice. Before relying on them, have someone qualified review
// them, ideally BU's student organization office or the Office of the General Counsel.
// When the data handling changes (a new form, a new provider, analytics), update the matching
// section here and bump EFFECTIVE_DATE.

import type { PageIntro } from './types'

export const CONTACT_EMAIL = 'hello@proto.boston'
export const EFFECTIVE_DATE = 'December 30, 2026'

/** A link inside legal copy. `/…` routes inside the site; anything else opens as a plain link. */
export interface LegalLink {
  label: string
  href: string
}

/** A run of text: plain, a link, or a bold lead-in like "Join form:". */
export type Inline = string | LegalLink | { strong: string }

/** One paragraph, or one list item. A string when it has no links or bold. */
export type Rich = string | readonly Inline[]

export type Block = Rich | { list: readonly Rich[] }

export interface LegalSection {
  /** The anchor for the contents list, e.g. `#collect`. */
  id: string
  title: string
  body: readonly Block[]
}

export interface LegalDoc {
  intro: PageIntro
  contentsLabel: string
  sections: readonly LegalSection[]
  /** The other document, linked at the bottom. */
  other: LegalLink
}

const email: LegalLink = { label: CONTACT_EMAIL, href: `mailto:${CONTACT_EMAIL}` }
const privacyLink: LegalLink = { label: 'Privacy Policy', href: '/privacy' }
const termsLink: LegalLink = { label: 'Terms', href: '/terms' }
const cloudflarePrivacy: LegalLink = { label: 'Cloudflare’s privacy policy', href: 'https://www.cloudflare.com/privacypolicy/' }

export const PRIVACY: LegalDoc = {
  intro: {
    path: '~/proto/privacy',
    title: 'Privacy',
    lede: 'What Proto collects, why, who else touches it and how to get it changed or deleted. Short version: only what you give us, in our forms or by signing in to the student home, no tracking, never sold.',
  },
  contentsLabel: 'On this page',
  other: { label: 'Read the Terms', href: '/terms' },
  sections: [
    {
      id: 'who',
      title: 'Who we are',
      body: [
        'Proto (a working name) is a free home in Boston for anyone who makes things, at any school or none: weekly build nights, group hackathon trips and demo nights. It was started and is run by students at Boston University. It’s affiliated with Spark!, and isn’t an official part of BU or Innovate@BU.',
        ['This policy covers proto.boston. When we say “we” or “us”, we mean the students who run it. Questions go to ', email, '.'],
      ],
    },
    {
      id: 'collect',
      title: 'What we collect',
      body: [
        'Only what you type into a form or the student home, what Google tells us if you sign in, plus what any website sees when you visit:',
        {
          list: [
            [{ strong: 'Joining.' }, ' Your name, email, year, track, field and what you bring to a team, and if you give them, your school and what you’re building. If you join again with the same email, we update what we have instead of making a second entry.'],
            [
              { strong: 'The fund interest list.' },
              ' Your name, email, year, the hackathon or project you have in mind, what you’d spend the money on and a rough amount.',
            ],
            [
              { strong: 'Applying for a role or a board seat.' },
              ' Your name, BU email and year, which role or seat, and what you send with it: for a role, your résumé (a PDF), a link if you add one and your answers to any questions it asks; for a board seat, what you write about why you want it. Applying again for the same role with the same email replaces what you sent before, résumé included.',
            ],
            [{ strong: 'Event RSVPs.' }, ' Your name and an email address (any address works, not just BU).'],
            [
              { strong: 'The student home.' },
              ' It’s for Google accounts at bu.edu, and for the people who run Proto. Signing in gives us your name, email address and Google account ID. We don’t keep your Google picture. On your profile you add the name you go by, a photo of yourself, your year and major, an introduction, up to three skills and your interests and, if you want, your pronouns, what you hope to get out of Proto, up to five projects (a link, a name and a picture each), prizes you’ve won, your Devpost profile, and your Discord, Instagram, X, LinkedIn and GitHub. Only people signed in to the student home can open your pictures, except your project pictures, which visitors can see in the Protoverse unless you turn that off. Until you publish it, your profile is a draft that other students can’t see. If you’d already joined Proto, we fill in the year you gave then.',
            ],
            [
              { strong: 'Hackathon cards and teams.' },
              ' How hard you go at a hackathon, how many teammates you want and who you’re looking for. Then which hackathons you’re going to and, for each, whether you’ve applied and what you heard back, and whether your card shows in its directory. We also note what you picked when we asked you to join our Discord; we don’t check it. Also who you ask to team up, the notes and answers that go with it, and which team you’re on.',
            ],
            [
              { strong: 'Visiting the site.' },
              ' Like every website, our host receives your IP address, browser type and the pages you request. We use your IP address to limit how often one connection can send our forms, which keeps out spam.',
            ],
            [
              { strong: 'The human check on our forms.' },
              ' Our forms run Cloudflare Turnstile, a quick check that tells people from bots. While the form is open, it looks at signals from your browser and device (such as your IP address and browser details) and, now and then, asks you to tick a box. We only get back a pass or fail, never those signals.',
            ],
            [
              { strong: 'Admins.' },
              ' The few people who run the site sign in to a private portal with Google. From Google we get their name, email address, profile picture and Google account ID. We never see their Google password, and we don’t keep Google’s access tokens.',
            ],
          ],
        },
        'We don’t ask for anything else, and we don’t buy data about you from anyone.',
      ],
    },
    {
      id: 'use',
      title: 'How we use it',
      body: [
        {
          list: [
            'Member details let us email you about build nights, trips and events, and help us plan things like team matching, which track needs what and which skills each team is missing.',
            'Fund interest sign-ups tell us how much demand there is, which we show sponsors as totals, and let us email you when the fund opens or changes.',
            'Applications for a role or a board seat are read by the students who run Proto, to decide who takes it on and to write to you about it.',
            'RSVPs let us plan food and space, and email you about that event (a room change, a reminder).',
            'Your profile and the hackathons you pick run the teammate directory: showing you to other students, putting likely matches first, carrying asks and showing your team how to reach each other. We also use your account to show you our announcements, to note which ones you’ve read, and to email you some of them. Each of those emails has a link that stops them.',
            'Request details keep the site running and safe: rate limiting, spotting abuse and fixing errors.',
          ],
        },
        'The people who run Proto can see what you sent through our forms in the admin portal. They can add private notes, export the member list as a spreadsheet and send emails from it. We use it only for Proto.',
        'We email you when someone asks you to team up, says yes, joins your team, leaves it or takes you off it.',
      ],
    },
    {
      id: 'share',
      title: 'Who we share it with',
      body: [
        'We don’t sell your information, rent it or share it for advertising. A few services do the work of running the site, and they handle data on our behalf:',
        {
          list: [
            [
              { strong: 'Other students.' },
              ' Once you publish your profile, anyone signed in to the student home can see all of it in the directory of each hackathon you’re going to: your photo, what you wrote, your projects, your pace, who you’re looking for and any accounts you listed. They can also see who’s on your team. If you hide your card, only your teammates and people with an open ask between you still see it. A note you send with an ask is for the person you asked. If you report someone’s card, the students who run Proto see that it was you; the person you reported doesn’t.',
            ],
            [{ strong: 'Your teammates.' }, ' Once you’re on a team together, they can see your email address. Nobody else in the directory can.'],
            [
              { strong: 'Cloudflare' },
              ' hosts the site and stores the database. Cloudflare also keeps short-lived request logs (IP address, browser, page) that we use to debug problems, and runs Turnstile, the human check on our forms, which sees your IP address and browser details to spot bots. See ',
              cloudflarePrivacy,
              '.',
            ],
            [{ strong: 'Resend' }, ' sends our emails, so it receives your name, email address and the message.'],
            [
              { strong: 'Google' },
              ' serves the site’s fonts, so your browser asks Google for them and Google sees your IP address and browser. Our emails load the same fonts when your mail app shows images. Google also handles sign-in.',
            ],
          ],
        },
        [
          { strong: 'Anyone, in the Protoverse.' },
          ' proto.boston/protoverse is open to people who aren’t signed in. Once you publish your profile, they can see your first name, your pixel person, your projects and their pictures, your posts, replies and drawings there, and your interests. While you’re in the Protoverse they can also see you move, react and speak. They can’t see your last name, photo, year, major, contacts, pace, team or the hackathons you’re going to. What you say in a speech bubble is kept for ten minutes, and longer only if someone reports it. To turn this off, open ',
          { label: 'your person in the Protoverse', href: '/protoverse?at=you' },
          ' and switch off Show Me to Visitors. Then only signed-in students see you there.',
        ],
        'Beyond that, we’d only share information if the law requires it, or with your OK. If a BU office takes Proto on officially one day, the records would move with it, and we’d update this page first.',
      ],
    },
    {
      id: 'google',
      title: 'Google user data',
      body: [
        'You sign in with Google in two places: the student home, where students find teammates, and the private admin portal, for the people who run Proto. You don’t need to sign in to browse the site or use our forms.',
        {
          list: [
            [
              { strong: 'What we ask Google for.' },
              ' The basic sign-in scopes only: openid, email and profile. From those we receive your name, email address, whether Google has verified that address, your profile picture and your Google account ID. We don’t ask for, and can’t see, your Gmail, Drive, Calendar, contacts or anything else in your Google account.',
            ],
            [
              { strong: 'How we use it.' },
              ' To confirm who you are and check that you’re allowed in: a bu.edu account or our list of admins for the student home, the list of admins for the portal. In the student home, your first name starts your profile off, and you can change it. We don’t use or keep your Google picture there. Your email address is where we send team emails and announcements, and what your teammates see. In the portal, we show your name and picture and record which admin made a change or sent an email. Nothing else: not for advertising, not for profiling, and not to train any AI or machine-learning model.',
            ],
            [
              { strong: 'Sharing.' },
              ' We don’t sell Google user data. In the student home, other signed-in students see the name on your profile, and your teammates see your email address, as described above. The first name on your profile also shows to visitors in the Protoverse unless you turn that off. Resend receives your name and email address to send you our emails. It’s stored in our own database on Cloudflare, which hosts the site for us.',
            ],
            [
              { strong: 'Storage and retention.' },
              ' Google’s access and ID tokens are used once, during sign-in, and then thrown away. In the student home, your name, email and Google account ID stay with your profile until you delete your account, and a sign-in lasts up to 30 days. In the portal, we keep a session record (your email, name, picture and Google account ID) for up to 14 days; it’s deleted when an admin removes you. Either sign-in stops working when it expires or you sign out. An admin’s email address stays on the admin list until they’re removed.',
            ],
            [
              { strong: 'Deleting it.' },
              ' In the student home, “Delete my account”, at the foot of My Profile, does it at once. Admins can ask any admin to remove them. Or email ',
              email,
              ' and we’ll delete your account or admin record and its sessions. You can also revoke Proto’s access at any time from ',
              { label: 'your Google Account permissions', href: 'https://myaccount.google.com/permissions' },
              '.',
            ],
          ],
        },
        [
          'Proto’s use of information received from Google APIs adheres to the ',
          { label: 'Google API Services User Data Policy', href: 'https://developers.google.com/terms/api-services-user-data-policy' },
          ', including the Limited Use requirements.',
        ],
      ],
    },
    {
      id: 'storage',
      title: 'Cookies and local storage',
      body: [
        'The public pages set no cookies for people who don’t sign in, and the site runs no analytics, ads or third-party trackers.',
        [
          'The forms load Cloudflare Turnstile from Cloudflare’s own site, in a small frame of its own. It uses what it gathers only to tell people from bots, not for ads or to follow you around the web; Cloudflare explains what it keeps in ',
          cloudflarePrivacy,
          '.',
        ],
        'When you RSVP, your browser remembers it in local storage, on your own device, so the button still says you’re going after a reload. It holds only the event’s number, never your name or email. Clearing your browser’s site data removes it.',
        'Signing in to the student home sets a cookie that keeps you signed in for up to 30 days. Scripts on the page can’t read it, and signing out clears it. Your browser also notes in local storage that you’ve signed in here before, so the top bar can say “Your home”.',
        'Admins get a cookie of their own for the portal, which works the same way and lasts up to 14 days. Another cookie lasts only a few minutes while a Google sign-in is in progress.',
      ],
    },
    {
      id: 'keep',
      title: 'How long we keep it',
      body: [
        'Member, fund interest, application and RSVP records stay until you ask us to delete them, or until we clear out old records ourselves. Unsubscribing stops the emails but keeps your record so we know not to email you. Your student profile, pictures, hackathons, asks, teams and which announcements you’ve read stay until you delete your account, and so do reports about your card, or until we clear out old records ourselves; a hackathon ending doesn’t delete them. Student sign-ins end after 30 days and admin sign-ins after 14. Cloudflare’s request logs are kept only for a short time.',
      ],
    },
    {
      id: 'choices',
      title: 'Your choices',
      body: [
        {
          list: [
            [
              { strong: 'Unsubscribe.' },
              ' Every member email and announcement has a one-click unsubscribe link at the bottom. Joining again turns member emails back on. Emails about an event you RSVP’d to, the fund or an application don’t have that link: reply to one or email us and we’ll take you off.',
            ],
            [
              { strong: 'Your card.' },
              ' Edit your profile and your hackathons whenever you like. Hide your card to leave a directory and stop new asks. Your teammates and anyone with an open ask between you still see it.',
            ],
            [
              { strong: 'Delete your account.' },
              ' “Delete my account”, under Edit profile on your profile page, removes your profile, cards, asks and team places at once. What a team wrote together stays with whoever is still on it. RSVPs and the mailing list are separate records, and stay until you ask.',
            ],
            [
              { strong: 'Team emails.' },
              ' These have no unsubscribe link. Hiding your card stops new asks; deleting your account stops all of them.',
            ],
            [
              { strong: 'Get a copy, fix or delete.' },
              ' Email ',
              email,
              ' from the address you signed up with and we’ll send you what we have, correct it or delete it everywhere it appears. We aim to answer within a couple of weeks.',
            ],
            [
              { strong: 'Names and photos on the site.' },
              ' If you appear on the Board or Wins pages and want something changed or taken down, email us.',
            ],
          ],
        },
      ],
    },
    {
      id: 'age',
      title: 'Students and age',
      body: [
        'Proto is for Boston University students, and RSVPs are open to anyone coming to an event. The site isn’t meant for children under 13, and we don’t knowingly collect their information. If you think a child has sent us something, email us and we’ll delete it.',
        'We’re not the university, so what you send us isn’t part of your BU education record.',
      ],
    },
    {
      id: 'security',
      title: 'Security',
      body: [
        'Everything travels over HTTPS. Only signed-in admins can reach the portal, only signed-in students and admins can reach the directory, and scripts can’t read either sign-in cookie. The forms are rate limited and screened for spam bots, partly with Cloudflare Turnstile. No system is perfectly secure, though, so please don’t put anything sensitive in a form: we never need passwords, ID numbers or financial details.',
      ],
    },
    {
      id: 'changes',
      title: 'Changes to this policy',
      body: [
        'If we change what we collect or how we use it, we’ll update this page and the date at the top. If a change is big, we’ll email members about it too.',
      ],
    },
    {
      id: 'contact',
      title: 'Contact',
      body: [['Questions, requests or worries: ', email, '. Real students read it. See also our ', termsLink, '.']],
    },
  ],
}

export const TERMS: LegalDoc = {
  intro: {
    path: '~/proto/terms',
    title: 'Terms',
    lede: 'The ground rules for using proto.boston and coming along to what we run. Plain words, not a contract-shaped wall of text.',
  },
  contentsLabel: 'On this page',
  other: { label: 'Read the Privacy Policy', href: '/privacy' },
  sections: [
    {
      id: 'what',
      title: 'What this site is',
      body: [
        'Proto (a working name) is a free home in Boston for anyone who makes things, started by students at Boston University. This site lists our build nights, events and hackathon trips, shows what members have built, and has forms to join, RSVP and say you’d use the planned fund.',
        'It’s run by students. It isn’t an official BU site. We’re affiliated with Spark!; nothing here is official with Innovate@BU yet. By using the site you agree to these terms. If you don’t, please don’t use it.',
      ],
    },
    {
      id: 'using',
      title: 'Using the site',
      body: [
        {
          list: [
            'Only put your own, real details in our forms. Don’t sign anyone else up.',
            'Don’t spam the forms, flood the site, try to break in or get around the rate limits. Each connection can send a form only so many times a minute.',
            'Don’t use the site for anything illegal, or to harass anyone.',
          ],
        },
        'We can remove sign-ups, block traffic or stop emailing anyone who misuses the site.',
      ],
    },
    {
      id: 'events',
      title: 'Events and trips',
      body: [
        'Going to a build night, event or hackathon trip is your own choice, and you’re responsible for yourself while you’re there.',
        'Every hackathon has its own rules, code of conduct and terms, and so do venues and transport. Follow them: they decide what’s allowed, not us. An RSVP or a seat on a trip doesn’t guarantee you a place at an event that runs its own admissions.',
        'At anything Proto runs, treat people with respect. No harassment, discrimination or making anyone feel unwelcome. We may ask someone to leave, or stop inviting them, if they don’t.',
        'Plans change: times, rooms and trips can move or be cancelled. We’ll tell people who RSVP’d when we can.',
      ],
    },
    {
      id: 'fund',
      title: 'The fund',
      body: [
        'The Proto fund doesn’t exist yet. The form on the travel fund page is only an interest list.',
        {
          list: [
            'Signing up isn’t an application, and it doesn’t make you eligible for anything.',
            'Nothing on the site is an offer or a promise of money. The amounts shown are a plan and may change.',
            'The fund may never open, or may open with different rules. If it does, it’ll have its own terms.',
          ],
        },
      ],
    },
    {
      id: 'student-home',
      title: 'The student home',
      body: [
        [
          'Use what you see in the directory only to find teammates. Don’t share or scrape it, and don’t harass anyone. You can report a card that breaks these rules. We can hide a picture, take a profile down or remove people from the student home. The ',
          privacyLink,
          ' says who sees what.',
        ],
      ],
    },
    {
      id: 'content',
      title: 'Content and other sites',
      body: [
        'Project write-ups, photos and names belong to the people who made them. Please don’t reuse them without asking.',
        'If you connect your Devpost, we read your public profile and project pages there for your projects and prizes, when you connect it and when you ask us to check again. When you add a project’s link, we read that page for its name and picture. After a hackathon you said you were going to, we ask what you won, and a win one teammate adds goes on the whole team’s profiles; you can take it off yours. We look hackathons up on Devpost by name for their icons, and those icons and Devpost’s project pictures load in your browser from its picture server.',
        'We link to sites we don’t run, like MLH, Devpost, hackathons’ own pages, Google Maps and BU’s programs. Hackathon listings are partly gathered from public MLH and Devpost pages. We try to keep dates and details right, but always check the hackathon’s own site before you apply or travel. Those sites have their own terms and privacy policies.',
      ],
    },
    {
      id: 'admin',
      title: 'The admin portal',
      body: [
        'The admin portal is only for the people who run Proto and have been given access. Don’t try to get in otherwise.',
        [
          'Admins may use what people send in only for running Proto, as the ',
          privacyLink,
          ' describes, and must keep it private.',
        ],
      ],
    },
    {
      id: 'warranty',
      title: 'No warranty',
      body: [
        'We’re students doing this for free. The site and everything on it is provided as is: it may have mistakes, be out of date or go down, and we don’t promise otherwise.',
      ],
    },
    {
      id: 'liability',
      title: 'Limits on liability',
      body: [
        'As far as the law allows, Proto and the students who run it aren’t responsible for losses that come from using the site, relying on what it says, or going to events and hackathons, including ones run by others. This doesn’t take away any rights the law says can’t be taken away.',
      ],
    },
    {
      id: 'changes',
      title: 'Changes to these terms',
      body: [
        'We may update these terms. When we do, we’ll change the date at the top of this page. Using the site after that means you accept the new version.',
      ],
    },
    {
      id: 'contact',
      title: 'Contact',
      body: [['Questions about these terms: ', email, '. How we handle your information is in our ', privacyLink, '.']],
    },
  ],
}

/** The line under a form that collects personal details. */
export const PRIVACY_NOTE = {
  link: 'How we use this',
  href: '/privacy',
} as const

export const LEGAL_LINKS: readonly LegalLink[] = [
  { label: 'Privacy', href: '/privacy' },
  { label: 'Terms', href: '/terms' },
]
