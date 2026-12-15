import { NextResponse, type NextRequest } from "next/server";

// Cheap gate for pages: no session cookie → /login. The signature, the VTEX token and the
// rep's Sales Team membership are checked by the route handlers and server code, not here.
// API routes answer 401 JSON themselves, so they are excluded.

const SESSION_COOKIE = "tw_rep_session";

export function proxy(request: NextRequest) {
  if (request.cookies.has(SESSION_COOKIE)) return NextResponse.next();
  const url = new URL("/login", request.url);
  const next = request.nextUrl.pathname + request.nextUrl.search;
  if (next && next !== "/") url.searchParams.set("next", next);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!api|login|setup|_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|svg|webp|ico|css|js)$).*)"],
};
