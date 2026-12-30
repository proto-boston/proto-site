// Made once: building one takes far longer than using it, and an import asks for hundreds of days.
const BOSTON = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' })

/** Today in Boston as yyyy-mm-dd. Event dates are local days, and UTC rolls over mid-evening. */
export function bostonToday(): string {
  return BOSTON.format(new Date())
}

/** The day in Boston (yyyy-mm-dd) of a UTC timestamp as SQLite writes it ("2026-11-20 01:30:00"). */
export function bostonDay(stamp: string): string {
  return BOSTON.format(new Date(`${stamp.replace(' ', 'T')}Z`))
}
