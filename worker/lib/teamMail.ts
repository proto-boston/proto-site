// The three emails the student home sends: someone asked you to team up, someone said yes, and
// someone joined or left your team. Sent after the request has answered; a failure is logged and
// never undoes the change. They leave out the note people write to each other, so nobody can use
// Proto's address to send their own words or links: it's read on the site.

import { randomToken } from './crypto'
import { renderEmail } from './emailTemplate'
import { sendEmails } from './resend'

interface To {
  email: string
  name: string
}

export async function sendTeamMail(env: Env, origin: string, to: To[], subject: string, paragraphs: string[]): Promise<void> {
  try {
    // Braces are how the portal's emails take variables; a name or a hackathon with some stays as typed.
    const plain = (text: string) => text.replace(/\{\{|\}\}/g, '')
    const emails = to.map((recipient) => ({
      to: recipient.email,
      ...renderEmail({ subject: plain(subject), body: paragraphs.map(plain).join('\n\n'), recipient, reason: { kind: 'team' }, origin }),
    }))
    if (emails.length) await sendEmails(env, emails, `team-${randomToken(12)}`)
  } catch (error) {
    console.error('[email] team failed:', error)
  }
}
