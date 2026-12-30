import type { Context } from 'hono'
import type { AppEnv } from '../types'

/** The live room. There's one, on the coast most of its people are on. */
export const roomOf = (env: Env) => env.LIVE_ROOM.getByName('protoverse', { locationHint: 'enam' })

/** What a student may do, or who sees them, has changed: have their open pages connect again. The change stands even if the room can't be reached. */
export async function tellRoom(c: Context<AppEnv>, student: number): Promise<void> {
  try {
    await roomOf(c.env).changed(student)
  } catch (error) {
    console.error(error)
  }
}
