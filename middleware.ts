// middleware.ts
// Route protection — redirects unauthenticated users + protects admin routes

import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { verifyToken } from "./lib/auth";

const PROTECTED_ROUTES = ["/dashboard", "/upload"];
const AUTH_ROUTES      = ["/login", "/signup", "/verify-otp"];
const ADMIN_ROUTES     = ["/admin"];
const COOKIE_NAME      = "fortifyai_token"; // ← must match lib/auth.ts

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // ─── Read correct cookie name ─────────────────────
  const token = request.cookies.get(COOKIE_NAME)?.value;

  const isProtected = PROTECTED_ROUTES.some((r) => pathname.startsWith(r));
  const isAuthRoute  = AUTH_ROUTES.some((r) => pathname.startsWith(r));
  const isAdminRoute = ADMIN_ROUTES.some((r) => pathname.startsWith(r));

  // ─── Verify token ─────────────────────────────────
  const session = token ? await verifyToken(token) : null;

  // ─── Protect dashboard/upload routes ──────────────
  if (isProtected && !session) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("redirect", pathname);
    return NextResponse.redirect(url);
  }

  // ─── Protect admin routes ─────────────────────────
  if (isAdminRoute) {
    if (!session) {
      const url = request.nextUrl.clone();
      url.pathname = "/login";
      return NextResponse.redirect(url);
    }
    if (session.role !== "admin") {
      const url = request.nextUrl.clone();
      url.pathname = "/dashboard";
      return NextResponse.redirect(url);
    }
  }

  // ─── Redirect logged-in users away from auth pages ─
  if (isAuthRoute && session) {
    const url = request.nextUrl.clone();
    url.pathname = session.role === "admin" ? "/admin" : "/dashboard";
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/upload/:path*",
    "/admin/:path*",
    "/login",
    "/signup",
    "/verify-otp",
  ],
};