import { DurableObject } from 'cloudflare:workers';
import { randomBytes } from 'node:crypto';
import { intakeAction, readWorkspace, signIn, signOut } from '../src/api.mjs';
import { ownerRequest } from '../src/auth.mjs';
import { seedDemo } from '../src/demo-seed.mjs';
import { createIntake } from '../src/intake.mjs';
import { createSheets, sheetRecords } from '../src/sheets.mjs';
import { createWorkspaceStore } from './store.mjs';

const DAY = 24 * 60 * 60;

/** One visitor's private copy of the demo: leads, drafts, audit log and session key. Deleted after a day. */
export class Workspace extends DurableObject {
  async open() {
    if (this.intake) return;
    const { sql } = this.ctx.storage;
    sql.exec('CREATE TABLE IF NOT EXISTS state (name TEXT PRIMARY KEY, data TEXT NOT NULL)');
    sql.exec("INSERT OR IGNORE INTO state VALUES ('session_key', ?)", randomBytes(32).toString('hex'));
    this.sessionKey = sql.exec("SELECT data FROM state WHERE name = 'session_key'").one().data;
    const store = createWorkspaceStore(this.ctx.storage, 'intake');
    seedDemo(store);
    const sheets = createSheets({ demo: true, mirror: createWorkspaceStore(this.ctx.storage, 'sheets') });
    this.intake = createIntake({
      store,
      sync: lead => sheets.write(sheetRecords({ leads: [lead], drafts: [], events: [] })),
      syncAll: records => sheets.write(records)
    });
    if (await this.ctx.storage.getAlarm() === null) await this.ctx.storage.setAlarm(Date.now() + DAY * 1000);
  }
  async fetch(request) {
    await this.open();
    const { pathname } = new URL(request.url);
    const options = { getIntake: () => this.intake, sessionKey: this.sessionKey, allow: () => true };
    if (pathname === '/api/session' && request.method === 'POST') return signIn(request, options);
    if (pathname === '/api/intake' && request.method === 'POST') return intakeAction(request, options);
    if (pathname === '/api/intake' && request.method === 'GET') return readWorkspace(request, options);
    // The Worker asks this before it serves the owner page.
    if (pathname === '/owner') return new Response(null, { status: ownerRequest(request, this.sessionKey) ? 204 : 401 });
    return Response.json({ error: 'Not found' }, { status: 404 });
  }
  async alarm() {
    this.intake = undefined;
    await this.ctx.storage.deleteAll();
  }
}

const visitorId = request => request.headers.get('cookie')?.match(/(?:^|; )demo_visitor=([a-f0-9-]{36})(?:;|$)/)?.[1];

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const known = visitorId(request);
    const page = url.pathname.replace(/\/$/, '');
    if (page === '/owner' || page === '/owner.html') {
      const signedIn = known && (await env.WORKSPACES.getByName(known).fetch(new Request(new URL('/owner', url), { headers: request.headers }))).status === 204;
      if (!signedIn) return Response.redirect(new URL('/owner/login', url), 302);
      const response = new Response((await env.ASSETS.fetch(new Request(new URL('/owner', url)))).body, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY' } });
      return response;
    }
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    if (url.pathname === '/api/session' && request.method === 'DELETE') return signOut(request);
    // Reading needs a workspace that already exists, so a bare visit never creates one.
    if (!known && request.method !== 'POST') return Response.json({ error: 'Unauthorized' }, { status: 401 });
    const { success } = await env.DEMO_LIMIT.limit({ key: request.headers.get('cf-connecting-ip') || 'unknown' });
    if (!success) return Response.json({ error: 'The demo is busy. Please try again in a minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
    const id = known || crypto.randomUUID();
    const response = await env.WORKSPACES.getByName(id).fetch(request);
    if (known) return response;
    const withCookie = new Response(response.body, response);
    withCookie.headers.append('Set-Cookie', `demo_visitor=${id}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${DAY}${url.protocol === 'https:' ? '; Secure' : ''}`);
    return withCookie;
  }
};
