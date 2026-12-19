// Vercel Routing Middleware: everything except the login page and the auth API needs a signed-in
// session (cookie, see lib/auth.js). Page loads without one are sent to the login page; other
// requests (data, images, API) get 401. Runs before Vercel's CDN cache, so static files are covered.
import { sessionUser, configured } from './lib/auth.js';

const PUBLIC = new Set(['/login.html', '/api/auth', '/robots.txt', '/css/app.css']);

export default async function middleware(request) {
  const url = new URL(request.url);
  if (PUBLIC.has(url.pathname)) return undefined;
  if (!configured(process.env)) {
    return new Response('Sign-in is not set up: connect an Upstash Redis database to this Vercel project, then redeploy.\n', {
      status: 503, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
    });
  }
  if (await sessionUser(request, process.env)) return undefined;   // continue to the file or function
  const wantsPage = request.method === 'GET' && (url.pathname === '/' || url.pathname.endsWith('.html')) &&
    (request.headers.get('accept') || '').includes('text/html');
  if (wantsPage) {
    return new Response(null, { status: 302, headers: { location: '/login.html', 'cache-control': 'no-store' } });
  }
  return new Response('Sign in first.\n', { status: 401, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
}
