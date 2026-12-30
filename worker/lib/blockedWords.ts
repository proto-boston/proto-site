// A short list of slurs that posts and replies can't use. It's kept in base64 so this public repo
// doesn't read as a list of them: decode it to change it. It catches the plain spellings and the
// lazy disguises, and reports and the board are there for the rest.

export const BLOCKED: readonly string[] = atob('bmlnZ2VyIG5pZ2dhIGZhZ2dvdCBmYWcga2lrZSBzcGljIHdldGJhY2sgZ29vayB0cmFubnkgcmV0YXJkIHJhZ2hlYWQgdG93ZWxoZWFkIGJlYW5lcg==').split(' ')

const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', $: 's', '!': 'i' }

/** Whole words only, in any case, so a longer word that happens to hold one is left alone. */
export function hasBlockedWord(text: string): boolean {
  const plain = text
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    // A ! stands for an i only inside a word: at the end of one it's just shouting.
    .replace(/!(?![a-z0-9@$])/g, ' ')
  return (plain.match(/[a-z0-9@$!]+/g) ?? []).some((word) => {
    const folded = word.replace(/[013457@$!]/g, (mark) => LEET[mark])
    return BLOCKED.includes(folded) || (folded.endsWith('s') && BLOCKED.includes(folded.slice(0, -1)))
  })
}
