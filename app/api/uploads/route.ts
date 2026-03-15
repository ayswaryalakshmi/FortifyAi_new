// app/api/uploads/route.ts
// Returns list of uploaded images for current user

import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
	try {
		const session = await getSession();
		if (!session) {
			return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
		}

		const images = await prisma.uploadedImage.findMany({
			where: { userId: session.userId },
			include: { result: true },
			orderBy: { createdAt: "desc" },
		});

		return NextResponse.json({ images });
	} catch (error) {
		console.error("[UPLOADS_LIST_ERROR]", error);
		return NextResponse.json(
			{ error: "Internal server error" },
			{ status: 500 },
		);
	}
}
