// lib/admin-auth.ts
// Helper — verifies that the incoming request is from an authenticated admin
// Used in all /api/admin/* routes

import { NextResponse } from "next/server";
import { jwtVerify } from "jose";
import { cookies } from "next/headers";

const JWT_SECRET = new TextEncoder().encode(
	process.env.JWT_SECRET || "your-secret-key",
);

/**
 * Call this at the top of every admin API route.
 * Returns null if the user is a valid admin.
 * Returns a NextResponse error if not authorized.
 *
 * Usage:
 *   const authError = await verifyAdminFromRequest(req);
 *   if (authError) return authError;
 */
export async function verifyAdminFromRequest(
	req: Request,
): Promise<NextResponse | null> {
	try {
		// ─── Try Authorization header first (for fetch calls) ─
		const authHeader = req.headers.get("Authorization");
		let token: string | undefined;

		if (authHeader?.startsWith("Bearer ")) {
			token = authHeader.split(" ")[1];
		} else {
			// ─── Fall back to cookie ────────────────────────
			const cookieStore = await cookies();
			token = cookieStore.get("fortifyai_token")?.value;
		}

		if (!token) {
			return NextResponse.json(
				{ error: "Unauthorized — no token" },
				{ status: 401 },
			);
		}

		const { payload } = await jwtVerify(token, JWT_SECRET);

		if (payload.role !== "admin") {
			return NextResponse.json(
				{ error: "Forbidden — admin access only" },
				{ status: 403 },
			);
		}

		return null; // ✅ All good
	} catch {
		return NextResponse.json(
			{ error: "Unauthorized — invalid token" },
			{ status: 401 },
		);
	}
}
