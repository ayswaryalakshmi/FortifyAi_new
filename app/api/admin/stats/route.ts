// app/api/admin/stats/route.ts
// Admin API — dashboard stats (total users, uploads, analysis results)

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyAdminFromRequest } from "@/lib/admin-auth";

export async function GET(req: Request) {
	// ─── Verify admin ────────────────────────────────────
	const authError = await verifyAdminFromRequest(req);
	if (authError) return authError;

	try {
		// ─── Run all counts in parallel ──────────────────
		const [
			totalUsers,
			totalUploads,
			totalAnalyses,
			recentUsers,
			recentUploads,
		] = await Promise.all([
			prisma.user.count(),
			prisma.uploadedImage.count(),
			prisma.analysisResult.count(),

			// New users in last 7 days
			prisma.user.count({
				where: {
					createdAt: {
						gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
					},
				},
			}),

			// New uploads in last 7 days
			prisma.uploadedImage.count({
				where: {
					createdAt: {
						gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
					},
				},
			}),
		]);

		return NextResponse.json({
			totalUsers,
			totalUploads,
			totalAnalyses,
			recentUsers,
			recentUploads,
		});
	} catch (error) {
		console.error("[ADMIN_STATS_ERROR]", error);
		return NextResponse.json(
			{ error: "Failed to fetch stats" },
			{ status: 500 },
		);
	}
}
