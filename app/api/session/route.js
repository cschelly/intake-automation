import { sessionToken, validCredentials } from '../../../src/auth.mjs';
const attempts = new Map();
function cookie(request, value, age) { return `owner_session=${value}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${age}${new URL(request.url).protocol === 'https:' ? '; Secure' : ''}`; }
export async function POST(request) {
  if (request.headers.get('origin') && request.headers.get('origin') !== `${new URL(request.url).protocol}//${request.headers.get('host') || new URL(request.url).host}`) return Response.json({ error: 'Origin not allowed' }, { status: 403 });
  // Bounded per-process throttle for the local portfolio demo.
  const key = 'login';
  const entry = attempts.get(key) || { count: 0, until: Date.now() + 60000 };
  if (entry.until < Date.now()) { entry.count = 0; entry.until = Date.now() + 60000; }
  if (++entry.count > 30) return Response.json({ error: 'Please wait a minute before trying again.' }, { status: 429 });
  attempts.set(key, entry);
  try {
    const body = await request.json();
    if (!validCredentials(body.email, body.password)) return Response.json({ error: 'Email or password is incorrect.' }, { status: 401 });
    return Response.json({ ok: true }, { headers: { 'Set-Cookie': cookie(request, sessionToken(), 28800), 'Cache-Control': 'no-store' } });
  } catch { return Response.json({ error: 'Unable to sign in.' }, { status: 400 }); }
}
export async function DELETE(request) {
  if (request.headers.get('origin') && request.headers.get('origin') !== `${new URL(request.url).protocol}//${request.headers.get('host') || new URL(request.url).host}`) return Response.json({ error: 'Origin not allowed' }, { status: 403 });
  return Response.json({ ok: true }, { headers: { 'Set-Cookie': cookie(request, '', 0) } });
}
