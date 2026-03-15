// lib/otp.ts
// OTP generation and validation utilities

import { prisma } from "./prisma";
import { sendOtpEmail } from "./mailer";

// ─── Generate 6-digit OTP ──────────────────────────────
export function generateOtp(): string {
	return Math.floor(100000 + Math.random() * 900000).toString();
}

// ─── Create OTP Record & Send Email ────────────────────
export async function createAndSendOtp(
	userId: string,
	email: string,
	name: string,
): Promise<void> {
	// Invalidate any existing OTPs for this user
	await prisma.otp.updateMany({
		where: { userId, used: false },
		data: { used: true },
	});

	const code = generateOtp();
	const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes

	await prisma.otp.create({
		data: {
			code,
			userId,
			expiresAt,
		},
	});

	// Send OTP email
	await sendOtpEmail(email, code, name);
}

// ─── Verify OTP ────────────────────────────────────────
export async function verifyOtp(
	userId: string,
	code: string,
): Promise<boolean> {
	const otp = await prisma.otp.findFirst({
		where: {
			userId,
			code,
			used: false,
			expiresAt: { gt: new Date() },
		},
		orderBy: { createdAt: "desc" },
	});

	if (!otp) return false;

	// Mark as used
	await prisma.otp.update({
		where: { id: otp.id },
		data: { used: true },
	});

	return true;
}
