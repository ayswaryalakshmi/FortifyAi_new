// app/api/auth/signup/route.ts
// Handles user registration

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import bcrypt from "bcryptjs";

export async function POST(req: Request) {
	try {
		const { name, email, password } = await req.json();

		// ─── Validate input ──────────────────────────────
		if (!name || !email || !password) {
			return NextResponse.json(
				{ error: "All fields are required" },
				{ status: 400 },
			);
		}

		// ─── Check if user already exists ────────────────
		const existingUser = await prisma.user.findUnique({
			where: { email: email.toLowerCase() },
		});

		if (existingUser) {
			return NextResponse.json(
				{ error: "An account with this email already exists" },
				{ status: 409 },
			);
		}

		// ─── Hash password & create user ─────────────────
		const hashedPassword = await bcrypt.hash(password, 12);

		const user = await prisma.user.create({
			data: {
				name: name.trim(),
				email: email.toLowerCase().trim(),
				hashedPassword,
			},
		});

		return NextResponse.json(
			{
				message: "Account created successfully",
				userId: user.id,
			},
			{ status: 201 },
		);
	} catch (error) {
		console.error("[SIGNUP_ERROR]", error);
		return NextResponse.json(
			{ error: "Internal server error" },
			{ status: 500 },
		);
	}
}
// hiii