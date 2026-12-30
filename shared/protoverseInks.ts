// What the page needs of the Protoverse's rules, on its own so it can read them without zod.

/** How long something said out loud can be. */
export const SAY_MAX = 80
/** A drawing's squares, across and down, and how many inks there are. 0 is the paper. */
export const DRAWING = { w: 48, h: 32, inks: 9 } as const
/** What a drawing's digits are drawn in, 0 the paper. */
export const DRAWING_INKS = ['#f6f7e9', '#0c1d27', '#133cdc', '#2cdaf5', '#8fa5ff', '#fbf989', '#ffb066', '#ff6b5e', '#2c9a78'] as const
