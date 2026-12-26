// Whether this browser has signed in to the student home, so the top bar on the public pages can
// say "Your home" without asking the server on every one of them. Only a hint: the session cookie
// is what counts, and /home sorts it out if the two disagree.

import { useSyncExternalStore } from 'react'

const KEY = 'proto:home'
const CHANGED = 'proto:home'

// localStorage throws in some private modes; then the bar just says "Sign in".
const read = () => {
  try {
    return localStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}

export function rememberSignedIn(signedIn: boolean) {
  if (read() === signedIn) return
  try {
    if (signedIn) localStorage.setItem(KEY, '1')
    else localStorage.removeItem(KEY)
  } catch {
    return
  }
  window.dispatchEvent(new Event(CHANGED))
}

const subscribe = (listener: () => void) => {
  window.addEventListener(CHANGED, listener)
  window.addEventListener('storage', listener)
  return () => {
    window.removeEventListener(CHANGED, listener)
    window.removeEventListener('storage', listener)
  }
}

export const useSignedInHint = () => useSyncExternalStore(subscribe, read, () => false)
