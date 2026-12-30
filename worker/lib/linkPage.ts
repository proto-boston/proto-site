// What a pasted link says about itself, so adding a project is mostly pasting it: its name for the form,
// and its picture, kept with the project like an uploaded one so nobody's visit is told to another site.

import { LIMITS } from '../../shared/match.ts'
import { absoluteUrl, cleanText, decodeEntities, metaContent, politeFetch } from './importers/common.ts'
import { PROJECT_MAX_BYTES } from './studentPhotos.ts'
import { sniffPicture } from './pictures.ts'

/** Plenty for a page's head, which is where all of this is. */
const PAGE_MAX_BYTES = 3_000_000

const words = (slug: string) =>
  decodeURIComponent(slug)
    .split(/[-_]+/)
    .filter(Boolean)
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join(' ')

/** The name in the address itself, on the sites where it's there: a repository, or a project on Devpost. */
export function nameInLink(link: string): string {
  const { hostname, pathname } = new URL(link)
  const parts = pathname.split('/').filter(Boolean)
  const host = hostname.replace(/^www\./, '')
  if (host === 'github.com' && parts.length >= 2) return words(parts[1].replace(/\.git$/, '')).slice(0, LIMITS.title)
  // Devpost puts six letters and digits after a name that was taken.
  if (host === 'devpost.com' && parts[0] === 'software' && parts[1]) return words(parts[1].replace(/-(?=[a-z]*\d)[a-z0-9]{6}$/, '')).slice(0, LIMITS.title)
  return ''
}

/** What a page calls itself, and the picture it gives for being shared. */
export function aboutPage(html: string, url: string): { title: string; picture: string } {
  const title = metaContent(html, 'og:title') || decodeEntities(/<title[^>]*>([^<]*)/i.exec(html)?.[1] ?? '')
  const picture = metaContent(html, 'og:image') || metaContent(html, 'twitter:image')
  return { title: cleanText(title).slice(0, LIMITS.title), picture: absoluteUrl(picture, url) ?? '' }
}

/** A public site by name, never an address inside someone's network. */
const isPublic = (link: string) => {
  const { protocol, hostname, port } = new URL(link)
  return protocol === 'https:' && port === '' && /\.[a-z]{2,}$/i.test(hostname) && !/\.(local|internal|localhost)$/i.test(hostname)
}

async function bodyOf(url: string, accept: string, most: number): Promise<Uint8Array | null> {
  if (!isPublic(url)) return null
  const response = await politeFetch(url, accept)
  if (!response.ok || !response.body || Number(response.headers.get('Content-Length') ?? 0) > most) {
    await response.body?.cancel()
    return null
  }
  const chunks: Uint8Array[] = []
  let size = 0
  const reader = response.body.getReader()
  for (let next = await reader.read(); !next.done; next = await reader.read()) {
    size += next.value.byteLength
    // A server needn't say how much is coming, so it's counted as it does.
    if (size > most) {
      await reader.cancel()
      return null
    }
    chunks.push(next.value)
  }
  const bytes = new Uint8Array(size)
  let at = 0
  for (const chunk of chunks) {
    bytes.set(chunk, at)
    at += chunk.byteLength
  }
  return bytes
}

const read = async (link: string) => {
  const page = await bodyOf(link, '*/*', PAGE_MAX_BYTES)
  return page && aboutPage(new TextDecoder().decode(page), link)
}

/** A name for the link, or empty. Never throws: they can type one. */
export async function nameOf(link: string): Promise<string> {
  return nameInLink(link) || (await read(link).catch(() => null))?.title || ''
}

/** The page's own picture, or null when it has none we can keep. Never throws. */
export async function pictureOf(link: string): Promise<Uint8Array | null> {
  try {
    const picture = (await read(link))?.picture
    const bytes = picture ? await bodyOf(picture, 'image/*', PROJECT_MAX_BYTES) : null
    return bytes && ['jpg', 'png', 'webp'].includes(sniffPicture(bytes.subarray(0, 16)) ?? '') ? bytes : null
  } catch {
    return null
  }
}
