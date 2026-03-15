// app/api/admin/uploads/route.ts
// Admin API — fetch all uploads with user info and analysis results

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyAdminFromRequest } from "@/lib/admin-auth";

export async function GET(req: Request) {
	const authError = await verifyAdminFromRequest(req);
	if (authError) return authError;

	try {
		const uploads = await prisma.uploadedImage.findMany({
			include: {
				user: {
					select: { id: true, name: true, email: true },
				},
				result: {
					select: { score: true, label: true, details: true },
				},
			},
			orderBy: { createdAt: "desc" },
			take: 100, // Limit to latest 100
		});

		return NextResponse.json({ uploads });
	} catch (error) {
		console.error("[ADMIN_UPLOADS_ERROR]", error);
		return NextResponse.json(
			{ error: "Failed to fetch uploads" },
			{ status: 500 },
		);
	}
}

// ─── DELETE an upload ────────────────────────────────────
export async function DELETE(req: Request) {
	const authError = await verifyAdminFromRequest(req);
	if (authError) return authError;

	try {
		const { uploadId } = await req.json();

		if (!uploadId) {
			return NextResponse.json({ error: "uploadId is required" }, { status: 400 });
		}

		await prisma.uploadedImage.delete({ where: { id: uploadId } });

		return NextResponse.json({ message: "Upload deleted successfully" });
	} catch (error) {
		console.error("[ADMIN_DELETE_UPLOAD_ERROR]", error);
		return NextResponse.json(
			{ error: "Failed to delete upload" },
			{ status: 500 },
		);
	}
}
