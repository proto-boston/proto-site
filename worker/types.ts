import type { Me } from '../shared/api'
import type { Student } from '../shared/home'

/** The signed-in admin, set on the context by requireAdmin. */
export interface AdminSession extends Me {
  /** Google's stable account id. */
  googleSub: string
}

/** Hono's environment for every route: Worker bindings plus per-request variables. */
export interface AppEnv {
  Bindings: Env
  Variables: {
    admin: AdminSession
    /** The signed-in student, set by requireStudent on /api/home routes. */
    student: Student
  }
}
