/** What's been answered on the sign-up so far: the join page's picture builds with it. */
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
