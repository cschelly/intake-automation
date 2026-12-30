import { createHmac, timingSafeEqual, randomBytes } from 'node:crypto';
export const DEMO_EMAIL = 'owner@tidyhome.demo';
export const DEMO_PASSWORD = 'TidyHome2026!';
const secret = () => {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  if (process.env.DEMO_MODE === 'true') return globalThis.demoSessionSecret ||= randomBytes(32).toString('hex');
  throw new Error('SESSION_SECRET is required');
};
const sign = (value, key = secret()) => createHmac('sha256', key).update(value).digest('hex');
// Each function takes an optional signing key; without one it uses this server's own.
export function sessionToken(key) { const expires = String(Date.now() + 8 * 3600000); return `${expires}.${sign(expires, key)}`; }
export function validSession(value, key) {
  if (typeof value !== 'string') return false;
  const [expires, signature, extra] = value.split('.');
  if (extra || !/^[a-f0-9]{64}$/.test(signature || '') || !/^\d+$/.test(expires) || Number(expires) < Date.now()) return false;
  const expected = sign(expires, key);
  return signature.length === expected.length && timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
}
export function ownerRequest(request, key) { return validSession(request?.headers.get('cookie')?.split('; ').find(item => item.startsWith('owner_session='))?.slice(14), key); }
export function validCredentials(email, password, key) {
  const expectedEmail = process.env.OWNER_EMAIL || (process.env.DEMO_MODE === 'true' ? DEMO_EMAIL : '');
  const expectedPassword = process.env.OWNER_PASSWORD || (process.env.DEMO_MODE === 'true' ? DEMO_PASSWORD : '');
  return Boolean(expectedEmail && expectedPassword) && sign(String(email), key) === sign(expectedEmail, key) && sign(String(password), key) === sign(expectedPassword, key);
}
