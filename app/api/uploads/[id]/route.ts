// app/api/uploads/[id]/route.ts
// GET single upload detail, DELETE upload

import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { unlink } from "fs/promises";
import path from "path";
import { invalidateUploadsCache } from "@/lib/uploadsCache";

// ─── GET: Fetch single image with result ─────────────
export async function GET(
	req: Request,
	{ params }: { params: { id: string } },
) {
	try {
		const session = await getSession();
		if (!session) {
			return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
		}

		const { id } = await params;

		const image = await prisma.uploadedImage.findFirst({
			where: { id, userId: session.userId },
			include: { result: true },
		});

		if (!image) {
			return NextResponse.json(
				{ error: "Image not found" },
				{ status: 404 },
			);
		}

		return NextResponse.json({ image });
	} catch (error) {
		console.error("[UPLOAD_DETAIL_ERROR]", error);
		return NextResponse.json(
			{ error: "Internal server error" },
			{ status: 500 },
		);
	}
}

// ─── DELETE: Remove image, result, and file ──────────
export async function DELETE(
	req: Request,
	{ params }: { params: { id: string } },
) {
	try {
		const session = await getSession();
		if (!session) {
			return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
		}

		const { id } = await params;

		// Verify ownership
		const image = await prisma.uploadedImage.findFirst({
			where: { id, userId: session.userId },
		});

		if (!image) {
			return NextResponse.json(
				{ error: "Image not found" },
				{ status: 404 },
			);
		}

		// Delete analysis result if exists
		await prisma.analysisResult.deleteMany({
			where: { imageId: id },
		});

		// Delete image record
		await prisma.uploadedImage.delete({
			where: { id },
		});

		// Try to delete file from disk (non-blocking)
		try {
			const filePath = path.join(process.cwd(), "public", image.url);
			await unlink(filePath);
		} catch {
			// File may not exist on disk, that's okay
		}
		await invalidateUploadsCache(session.userId);

		return NextResponse.json({ message: "Scan deleted successfully" });
	} catch (error) {
		console.error("[UPLOAD_DELETE_ERROR]", error);
		return NextResponse.json(
			{ error: "Internal server error" },
			{ status: 500 },
		);
	}
}
