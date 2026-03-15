// app/api/auth/verify-otp/route.ts
// Verifies OTP and creates session

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyOtp } from "@/lib/otp";
import { setSession } from "@/lib/auth";

export async function POST(req: Request) {
  try {
    const { userId, code } = await req.json();

    // ─── Validate input ──────────────────────────────
    if (!userId || !code) {
      return NextResponse.json(
        { error: "User ID and OTP code are required" },
        { status: 400 }
      );
    }

    // ─── Verify OTP ─────────────────────────────────
    const isValid = await verifyOtp(userId, code);

    if (!isValid) {
      return NextResponse.json(
        { error: "Invalid or expired OTP. Please try again." },
        { status: 401 }
      );
    }

    // ─── Fetch user details for session ──────────────
    const user = await prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      return NextResponse.json(
        { error: "User not found" },
        { status: 404 }
      );
    }

    // ─── Create session ─────────────────────────────
    await setSession({
      userId: user.id,
      email: user.email,
      name: user.name,
      role: user.role,   // ← ADD THIS LINE
    });

    return NextResponse.json({
      message: "Authentication successful",
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });
  } catch (error) {
    console.error("[VERIFY_OTP_ERROR]", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
