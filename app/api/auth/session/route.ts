// app/api/auth/session/route.ts
// Returns current user session info

import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";

export async function GET() {
  try {
    const session = await getSession();

    if (!session) {
      return NextResponse.json({ user: null }, { status: 401 });
    }

    return NextResponse.json({ user: session });
  } catch (error) {
    console.error("[SESSION_ERROR]", error);
    return NextResponse.json({ user: null }, { status: 500 });
  }
}
