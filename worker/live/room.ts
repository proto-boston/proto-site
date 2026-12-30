// The live room as Cloudflare runs it: one Durable Object, a small server that every page connects
// to. Its sockets are hibernating ones, so with nobody sending it leaves memory while they stay open,
// and costs nothing. hub.ts holds the rules, speech.ts what's been said.

import { DurableObject } from 'cloudflare:workers'
import { CLOSED } from '../../shared/live'
import { Hub, type Socket, type Who } from './hub'
import { type Said, Speech } from './speech'

/** The header the Worker puts who's connecting in. It writes over anything a browser sent. */
export const WHO = 'X-Protoverse-Who'
/** A page asks if the room is there every 25 seconds (src/protoverse/live.ts). One that hasn't for this long has gone. */
const QUIET = 90_000

export class LiveRoom extends DurableObject<Env> {
  private readonly speech: Speech
  private readonly hub: Hub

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
    })
    this.hub.wake(ctx.getWebSockets().filter((socket) => socket.readyState === WebSocket.OPEN))
  }

  override fetch(request: Request): Response {
    const who = JSON.parse(request.headers.get(WHO)!) as Who
    const [client, server] = Object.values(new WebSocketPair())
    if (this.hub.size) this.hub.sweep((socket) => this.quiet(socket as WebSocket))
    if (!this.hub.hasRoom(who)) {
      // A browser can't read why an upgrade was refused, only why a socket closed.
      server.accept()
      server.close(CLOSED.full, 'The Protoverse is full')
      return new Response(null, { status: 101, webSocket: client })
    }
    this.ctx.acceptWebSocket(server)
    this.hub.open(server, who)
    return new Response(null, { status: 101, webSocket: client })
  }

  /** Only one that has asked before: a page that has just opened hasn't yet. */
  private quiet(socket: WebSocket): boolean {
    const asked = this.ctx.getWebSocketAutoResponseTimestamp(socket)
    return asked !== null && Date.now() - asked.getTime() > QUIET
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
    this.hub.changed(student)
  }
}
