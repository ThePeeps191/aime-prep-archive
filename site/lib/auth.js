// Accounts and sessions for the Vercel deployment (used by middleware.js and api/*).
//
// Accounts live in Redis (aimeprep:user:<name> = {salt, hash, created}); passwords are stored as
// salted PBKDF2 hashes. A few built-in accounts (SEEDS) work before they exist in Redis and are copied
// there on first sign-in. Sessions are a signed cookie (HMAC-SHA256) so the middleware can check them
// without a database call. The signing secret is SESSION_SECRET, or else the Redis REST token.
//
// Deliberately basic: no rate limiting, no password rules beyond a minimum length, no e-mail.
import { redis, redisConfig } from './store.js';

export const COOKIE = 'aime_session';
const SESSION_DAYS = 180;
const ITER = 100000;
const NAME_RE = /^[a-z0-9._-]{2,32}$/;
export const MIN_PASSWORD = 3;

// built-in accounts: name -> { salt, hash } (PBKDF2-SHA256, ITER rounds; hex)
const SEEDS = {
  mucube: { salt: 'a1ad2c6a26cf0b0b0df555d7396d7be3', hash: '99a7f7498792509157e51577ed1e0c5dc6ab3905df042132a3d268961ae6bd0a' },
  danny: { salt: 'e6c0b98711fb9e5dd3c4c5d4c4be7785', hash: '48afcb9d5f87ec82e9530bf6380dad536ce15273c3e6d31185d7e509306127aa' },
};

export const normName = (s) => String(s || '').trim().toLowerCase();
export const validName = (s) => NAME_RE.test(s);

const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const randomHex = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));

export async function hashPassword(pass, salt) {
  const key = await crypto.subtle.importKey('raw', enc.encode(String(pass)), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: ITER }, key, 256);
  return hex(bits);
}

// compare without returning early
function sameText(a, b) {
  const x = enc.encode(String(a)), y = enc.encode(String(b));
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] || 0) ^ (y[i] || 0);
  return diff === 0;
}

function secretOf(env) {
  return env.SESSION_SECRET || env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN || '';
}
async function hmac(secret, text) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, enc.encode(text)));
}

// ---------------------------------------------------------------- sessions
export async function sessionCookie(name, env, request) {
  const exp = Date.now() + SESSION_DAYS * 864e5;
  const body = name + '.' + exp;
  const sig = await hmac(secretOf(env), body);
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return `${COOKIE}=${body}.${sig}; Path=/; Max-Age=${SESSION_DAYS * 86400}; HttpOnly; SameSite=Lax${secure}`;
}
export function clearCookie(request) {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${secure}`;
}
function readCookie(request) {
  const raw = request.headers.get('cookie') || '';
  for (const part of raw.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === COOKIE) return part.slice(i + 1).trim();
  }
  return '';
}
// -> user name, or null when there is no valid session
export async function sessionUser(request, env) {
  const secret = secretOf(env);
  if (!secret) return null;
  const m = /^([a-z0-9._-]{2,32})\.(\d{10,16})\.([0-9a-f]{64})$/.exec(readCookie(request));
  if (!m || +m[2] < Date.now()) return null;
  return sameText(await hmac(secret, m[1] + '.' + m[2]), m[3]) ? m[1] : null;
}
export const configured = (env) => !!(secretOf(env) && redisConfig(env));

// ---------------------------------------------------------------- accounts
const userKey = (name) => 'aimeprep:user:' + name;

async function getAccount(cfg, name) {
  const raw = await redis(cfg, ['GET', userKey(name)]);
  if (raw) { try { return JSON.parse(raw); } catch (e) { return null; } }
  return null;
}

// names of everyone who has an account
export async function listAccounts(cfg) {
  const names = new Set();
  let cursor = '0';
  do {
    const [next, keys] = await redis(cfg, ['SCAN', cursor, 'MATCH', userKey('*'), 'COUNT', 1000]);
    keys.forEach((k) => names.add(k.slice(userKey('').length)));
    cursor = String(next);
  } while (cursor !== '0');
  return [...names].filter(validName).sort();
}
// -> when the account was made (0 = not recorded), or null when there is none
export async function accountCreated(cfg, name) {
  const acct = await getAccount(cfg, name);
  return acct ? +acct.created || 0 : null;
}

// -> true if name/password match a stored or built-in account
export async function checkLogin(env, name, pass) {
  const cfg = redisConfig(env);
  const acct = await getAccount(cfg, name);
  if (acct) return sameText(await hashPassword(pass, acct.salt), acct.hash);
  const seed = SEEDS[name];
  if (!seed || !seed.hash) { await hashPassword(pass, 'no-such-user'); return false; }   // similar timing
  if (!sameText(await hashPassword(pass, seed.salt), seed.hash)) return false;
  await redis(cfg, ['SET', userKey(name), JSON.stringify({ salt: seed.salt, hash: seed.hash, created: Date.now(), seed: 1 }), 'NX']);
  return true;
}

// -> 'ok' | 'taken'
export async function createAccount(env, name, pass) {
  const cfg = redisConfig(env);
  if (SEEDS[name] && !(await getAccount(cfg, name))) return 'taken';
  const salt = randomHex(16);
  const rec = { salt, hash: await hashPassword(pass, salt), created: Date.now() };
  const res = await redis(cfg, ['SET', userKey(name), JSON.stringify(rec), 'NX']);
  return res === 'OK' ? 'ok' : 'taken';
}
