// Every word in the Protoverse's character editor, and the names of what it can be coloured with.
// The student home's words about who sees you are here too, so both places say the same thing.
// A list of names follows the list in protoverse/figure.ts it names, place by place.

export const YOU = {
  title: 'Your Person',
  turn: 'Turn your person',
  tabs: { head: 'Head', top: 'Top', bottom: 'Legs and Shoes' },
  hair: 'Hair',
  outfit: 'Outfit',
  skin: 'Skin',
  locks: 'Hair color',
  hat: 'Hat color',
  top: 'Top color',
  trim: 'Trim',
  legs: 'Trousers',
  shoes: 'Shoes',
  surprise: 'Surprise Me',
  undo: 'Undo',
  save: 'Save',
  saving: 'Saving…',
  saved: 'Saved',
  unsaved: 'Not saved yet',
  signedOut: 'Everyone at Proto gets a person of their own. Sign in to change yours.',
  signIn: 'Sign In',
  unpublished: 'Publish your profile and your person joins the crowd. Then make them look like you.',
  finish: 'Finish Your Profile',
} as const

/** Who sees you without signing in: the switch, in the editor and in setting up. */
export const VISITORS = {
  part: 'Protoverse',
  label: 'Show Me to Visitors',
  setup: 'Show me in the public Protoverse',
  text: 'Anyone can see your first name, your person, your projects, posts and interests.',
  failed: 'That didn’t go through. Try again.',
} as const

export const HAIR_NAMES = ['Short', 'Quiff', 'Buzz cut', 'Long', 'Bob', 'Ponytail', 'Bun', 'Curly', 'Puffs', 'Locs', 'Braids', 'Hijab', 'Turban', 'Beanie', 'Cap', 'Pigtails']
/** The ones that are mostly cloth, in the trim's colour. */
export const HATS = ['Hijab', 'Turban', 'Beanie', 'Cap']
export const OUTFIT_NAMES = ['T-shirt', 'Hoodie', 'Jacket', 'Stripes', 'Dress', 'Overalls', 'Varsity', 'Puffer']

export const COLOR_NAMES = {
  skin: ['Porcelain', 'Peach', 'Sand', 'Honey', 'Caramel', 'Chestnut', 'Umber', 'Espresso'],
  locks: ['Black', 'Black', 'Dark brown', 'Dark brown', 'Brown', 'Chestnut', 'Light brown', 'Auburn', 'Ginger', 'Golden', 'Platinum', 'Silver', 'Periwinkle', 'Coral'],
  top: ['Sun', 'Sky', 'Iris', 'Cobalt', 'Coral', 'Cream', 'Amber', 'Blush', 'Ice', 'Slate', 'Lilac', 'Teal'],
  trim: ['Cream', 'Sun', 'Sky', 'Iris', 'Coral', 'Amber', 'Cobalt', 'Navy'],
  legs: ['Denim', 'Navy', 'Slate', 'Khaki', 'Charcoal', 'Tan', 'Periwinkle', 'Plum'],
  shoes: ['Cream', 'Sun', 'Coral', 'Sky', 'Charcoal', 'White', 'Brown', 'Iris'],
}
