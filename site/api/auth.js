// /api/auth: sign in, create an account, sign out, or ask who is signed in.
//   POST {action: "login"  | "signup", name, password} -> {user} + session cookie
//   POST {action: "logout"}                            -> clears the cookie
//   GET                                                -> {user} or 401
import { normName, validName, MIN_PASSWORD, checkLogin, createAccount, sessionCookie, clearCookie, sessionUser, configured } from '../lib/auth.js';

function json(body, status = 200, cookie) {
  const headers = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' };
  if (cookie) headers['set-cookie'] = cookie;
  return new Response(JSON.stringify(body), { status, headers });
}

export async function GET(request) {
  const user = await sessionUser(request, process.env);
  return user ? json({ user }) : json({ error: 'signed_out' }, 401);
}

export async function POST(request) {
  if (!configured(process.env)) return json({ error: 'not_configured' }, 503);
  let body;
  try { body = await request.json(); } catch (e) { return json({ error: 'bad_json' }, 400); }
  const action = body && body.action;
  if (action === 'logout') return json({ ok: true }, 200, clearCookie(request));
  if (action !== 'login' && action !== 'signup') return json({ error: 'bad_action' }, 400);

  const name = normName(body.name);
  const pass = String(body.password || '');
  if (!validName(name)) return json({ error: 'bad_name' }, 400);
  if (pass.length < MIN_PASSWORD || pass.length > 200) return json({ error: 'bad_password' }, 400);
  try {
    if (action === 'signup') {
      const r = await createAccount(process.env, name, pass);
      if (r === 'taken') return json({ error: 'taken' }, 409);
    } else if (!(await checkLogin(process.env, name, pass))) {
      return json({ error: 'wrong' }, 401);
    }
    return json({ user: name }, 200, await sessionCookie(name, process.env, request));
  } catch (e) {
    console.error('auth', e.message);
    return json({ error: 'storage_unavailable' }, 502);
  }
}
