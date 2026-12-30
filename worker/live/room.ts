// The live room as Cloudflare runs it: one Durable Object, a small server that every page connects
// to. Its sockets are hibernating ones, so with nobody sending it leaves memory while they stay open,
// and costs nothing. hub.ts holds the rules, speech.ts what's been said.

import { DurableObject } from 'cloudflare:workers'
import { CLOSED } from '../../shared/live'
import { Hub, type Socket, type Who } from './hub'
import { NOTHING, type Shown, shownBy } from './shown'
import { type Said, Speech } from './speech'

/** The header the Worker puts who's connecting in. It writes over anything a browser sent. */
export const WHO = 'X-Protoverse-Who'
/** A page asks if the room is there every 25 seconds (src/protoverse/live.ts). One that hasn't for this long has gone. */
const QUIET = 90_000
/** How long what visitors can be told of is kept before it's read again. */
const SHOWN_FOR = 60_000

export class LiveRoom extends DurableObject<Env> {
  private readonly speech: Speech
  private readonly hub: Hub
  private shown: Shown = NOTHING
  private read = -Infinity
  private reading: Promise<void> | null = null

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    this.speech = new Speech(ctx.storage)
    // Answered without waking the room.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'))
    this.hub = new Hub({
      now: () => Date.now(),
      later: (run, after) => void setTimeout(run, after),
      may: async (student) => {
        const row = await env.DB.prepare('SELECT 1 FROM students WHERE id = ? AND published_at IS NOT NULL AND taken_down_at IS NULL AND muted_at IS NULL').bind(student).first()
        return row !== null
      },
      keep: (student, text, at) => {
        const id = this.speech.add({ student, text, at })
        ctx.waitUntil(this.speech.watch(at))
        return id
      },
      // What there is, while newer is on its way. Before the first of it, a visitor's told of nothing but interests.
      shown: () => {
        if (Date.now() - this.read > SHOWN_FOR) ctx.waitUntil(this.freshen())
        return this.shown
      },
    })
    this.hub.wake(ctx.getWebSockets().filter((socket) => socket.readyState === WebSocket.OPEN))
  }

  /** Read what visitors can be told of, once however many ask. */
  private freshen(): Promise<void> {
    this.reading ??= shownBy(this.env.DB)
      .then((shown) => void ([this.shown, this.read] = [shown, Date.now()]))
      .catch((error: unknown) => {
        console.error(error)
        this.read = Date.now()
      })
      .finally(() => (this.reading = null))
    return this.reading
  }

  /** Whoever connects was looked up a moment before. If the board stopped them, or they went out of public view, in between, `changed` came too soon to find them. */
  private async check({ student, can, inside, public: open }: Who): Promise<void> {
    if (student === null) return
    const row = await this.env.DB.prepare('SELECT public, muted_at, published_at IS NOT NULL AND taken_down_at IS NULL AS up FROM students WHERE id = ?').bind(student).first<{ public: number; muted_at: string | null; up: number }>()
    const now = { inside: row?.up === 1, can: row?.up === 1 && !row.muted_at, open: row?.public === 1 }
    if (now.inside !== inside || now.can !== can || now.open !== open) this.hub.changed(student)
  }

  override async fetch(request: Request): Promise<Response> {
    const who = JSON.parse(request.headers.get(WHO)!) as Who
    const [client, server] = Object.values(new WebSocketPair())
    if (this.hub.size) this.hub.sweep((socket) => this.quiet(socket as WebSocket))
    if (!who.inside && Date.now() - this.read > SHOWN_FOR) await this.freshen()
    if (!this.hub.hasRoom(who)) {
      // A browser can't read why an upgrade was refused, only why a socket closed.
      server.accept()
      server.close(CLOSED.full, 'The Protoverse is full')
      return new Response(null, { status: 101, webSocket: client })
    }
    this.ctx.acceptWebSocket(server)
    this.hub.open(server, who)
    this.ctx.waitUntil(this.check(who).catch(console.error))
    return new Response(null, { status: 101, webSocket: client })
  }

  /** A page that has just opened hasn't asked yet, so for that it's how long it's been here. */
  private quiet(socket: WebSocket): boolean {
    const asked = this.ctx.getWebSocketAutoResponseTimestamp(socket)?.getTime() ?? (socket.deserializeAttachment() as { since?: number } | null)?.since
    return asked !== undefined && Date.now() - asked > QUIET
  }

  override async webSocketMessage(socket: WebSocket, message: string | ArrayBuffer): Promise<void> {
    await this.hub.message(socket as Socket, message)
  }

  override webSocketClose(socket: WebSocket): void {
    this.hub.closed(socket as Socket)
  }

  override webSocketError(socket: WebSocket): void {
    this.hub.closed(socket as Socket)
  }

  override async alarm(): Promise<void> {
    await this.speech.forget(Date.now())
  }

  // ---- Called by the Worker (routes.ts) ------------------------------------------------------------

  said(id: number): Said | null {
    return this.speech.find(id, Date.now())
  }

  changed(student: number): void {
    // Their projects may have come or gone from public view with them.
    this.read = -Infinity
    this.hub.changed(student)
  }
}
