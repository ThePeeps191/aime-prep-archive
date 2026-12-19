// Basic HTTP authentication for the Vercel deployment (used by middleware.js and api/*).
//
// Logins come from the AUTH_USERS environment variable: "name:password,name2:password2".
// Names may use letters, digits, '.', '_' and '-'; passwords may contain anything except ','.
// With AUTH_USERS unset or empty, every request is refused (fail closed).

const NAME_RE = /^[A-Za-z0-9._-]{1,40}$/;

export function parseUsers(raw) {
  const users = new Map();
  for (const part of String(raw || '').split(',')) {
    const entry = part.trim();
    const i = entry.indexOf(':');
    if (i <= 0) continue;
    const name = entry.slice(0, i).trim();
    const pass = entry.slice(i + 1);
    if (NAME_RE.test(name) && pass) users.set(name, pass);
  }
  return users;
}

// compare without returning early, so response time doesn't reveal how much of a password matched
function sameText(a, b) {
  const x = new TextEncoder().encode(String(a));
  const y = new TextEncoder().encode(String(b));
  let diff = x.length ^ y.length;
  const n = Math.max(x.length, y.length);
  for (let i = 0; i < n; i++) diff |= (x[i] || 0) ^ (y[i] || 0);
  return diff === 0;
}

function decodeBasic(header) {
  const m = /^Basic\s+([A-Za-z0-9+/=]+)\s*$/i.exec(header || '');
  if (!m) return null;
  let text;
  try {
    const bin = atob(m[1]);
    text = new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
  } catch (e) { return null; }
  const i = text.indexOf(':');
  if (i < 0) return null;
  return { name: text.slice(0, i), pass: text.slice(i + 1) };
}

// -> { ok: true, user } | { ok: false, status: 401 | 503 }
export function checkAuth(request, env) {
  const users = parseUsers(env.AUTH_USERS);
  if (!users.size) return { ok: false, status: 503 };
  const cred = decodeBasic(request.headers.get('authorization'));
  if (!cred) return { ok: false, status: 401 };
  let found = null;
  for (const [name, pass] of users) {
    // check every entry so the time taken doesn't depend on which one matched
    const hit = sameText(name, cred.name) & sameText(pass, cred.pass);
    if (hit && !found) found = name;
  }
  return found ? { ok: true, user: found } : { ok: false, status: 401 };
}

export function denied(status) {
  if (status === 503) {
    return new Response('Sign-in is not configured: set the AUTH_USERS environment variable in Vercel.\n', {
      status: 503, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
    });
  }
  return new Response('Sign in to open AIME Prep Archive.\n', {
    status: 401,
    headers: {
      'www-authenticate': 'Basic realm="AIME Prep Archive", charset="UTF-8"',
      'content-type': 'text/plain; charset=utf-8',
      'cache-control': 'no-store',
    },
  });
}
