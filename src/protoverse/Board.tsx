import { useVerse } from './context'

/** What's open beside the world. */
export function Board() {
  const { view } = useVerse()
  return view.on === 'world' ? null : <pre>{JSON.stringify(view)}</pre>
}
