// Vercel Routing Middleware: every request (pages, problem data, images, API) needs a login.
// It runs before Vercel's CDN cache, so cached static files are protected too. See lib/auth.js.
import { checkAuth, denied } from './lib/auth.js';

export default function middleware(request) {
  const auth = checkAuth(request, process.env);
  if (!auth.ok) return denied(auth.status);
  // returning nothing lets the request continue to the static file or function
  return undefined;
}
