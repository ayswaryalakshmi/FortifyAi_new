// app/api/upload/route.ts
// Handles image upload — saves metadata to database

import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { writeFile, mkdir } from "fs/promises";
import path from "path";
import { invalidateUploadsCache } from "@/lib/uploadsCache";

export async function POST(req: Request) {
	try {
		const session = await getSession();
		if (!session) {
			return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
		}

		const formData = await req.formData();
		const file = formData.get("image") as File;

		if (!file) {
			return NextResponse.json(
				{ error: "No image file provided" },
				{ status: 400 },
			);
		}

		// ─── Validate file type ─────────────────────────
		const allowedTypes = [
			"image/jpg",
			"image/jpeg",
			"image/png",
			"image/webp",
			"image/gif",
		];
		if (!allowedTypes.includes(file.type)) {
			return NextResponse.json(
				{
					error: "Invalid file type. Only JPEG, PNG, WebP, and GIF are allowed.",
				},
				{ status: 400 },
			);
		}

		// ─── Validate file size (max 10MB) ──────────────
		if (file.size > 10 * 1024 * 1024) {
			return NextResponse.json(
				{ error: "File too large. Maximum size is 10MB." },
				{ status: 400 },
			);
		}

		// ─── Save file to disk ──────────────────────────
		const bytes = await file.arrayBuffer();
		const buffer = Buffer.from(bytes);

		const uploadDir = path.join(process.cwd(), "public", "uploads");
		await mkdir(uploadDir, { recursive: true });

		const uniqueName = `${Date.now()}-${file.name.replace(/[^a-zA-Z0-9.-]/g, "_")}`;
		const filePath = path.join(uploadDir, uniqueName);
		await writeFile(filePath, buffer);

		// ─── Save to database ───────────────────────────
		const uploadedImage = await prisma.uploadedImage.create({
			data: {
				filename: file.name,
				url: `/uploads/${uniqueName}`,
				size: file.size,
				mimeType: file.type,
				userId: session.userId,
			},
		});
		await invalidateUploadsCache(session.userId);

		return NextResponse.json({
			message: "Image uploaded successfully",
			image: uploadedImage,
		});
	} catch (error) {
		console.error("[UPLOAD_ERROR]", error);
		return NextResponse.json(
			{ error: "Internal server error" },
			{ status: 500 },
		);
	}
}
