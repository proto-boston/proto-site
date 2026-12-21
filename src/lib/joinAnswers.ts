/** What's been answered on the sign-up so far: the picture beside it builds with it. */
export interface Answers {
  name: boolean
  email: boolean
  field: boolean
  year: boolean
  track: string
  skill: boolean
}

/** Whether two readings of the form say the same, so a keystroke that changes nothing redraws nothing. */
export const sameAnswers = (a: Answers, b: Answers) =>
  a.name === b.name && a.email === b.email && a.field === b.field && a.year === b.year && a.track === b.track && a.skill === b.skill

export const NOTHING: Answers = { name: false, email: false, field: false, year: false, track: '', skill: false }

/**
 * How far the picture has got: name, email, and field with year each bring a piece in. Of the
 * track and the skill, whichever comes first builds the record, the whole way, and the second
 * sets it off, ready to send.
 */
export function progress(answers: Answers) {
  const pieces = Number(answers.name) + Number(answers.email) + Number(answers.field && answers.year)
  const made = Number(answers.track !== '') + Number(answers.skill)
  return { pieces, built: made > 0 ? 1 : 0, ready: pieces === 3 && made === 2 }
}
