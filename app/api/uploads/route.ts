// app/api/uploads/route.ts
// Returns list of uploaded images for current user

import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";

type FilterStatus = "all" | "authentic" | "flagged" | "pending";
type SortOption = "newest" | "oldest" | "score-high" | "score-low";

export async function GET(req: Request) {
	try {
		const session = await getSession();
		if (!session) {
			return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
		}

		const { searchParams } = new URL(req.url);
		const page = Math.max(1, Number.parseInt(searchParams.get("page") || "1", 10) || 1);
		const pageSize = Math.min(
			50,
			Math.max(1, Number.parseInt(searchParams.get("pageSize") || "12", 10) || 12),
		);
		const search = (searchParams.get("search") || "").trim();
		const status = (searchParams.get("status") || "all") as FilterStatus;
		const sort = (searchParams.get("sort") || "newest") as SortOption;

		const where: Prisma.UploadedImageWhereInput = { userId: session.userId };
		if (status === "authentic") {
			where.result = { is: { label: "Authentic" } };
		} else if (status === "flagged") {
			where.result = { is: { label: { not: "Authentic" } } };
		} else if (status === "pending") {
			where.result = { is: null };
		}

		if (search) {
			where.OR = [
				{ filename: { contains: search, mode: "insensitive" } },
				{ result: { is: { label: { contains: search, mode: "insensitive" } } } },
			];
		}

		const orderBy = { createdAt: sort === "oldest" ? "asc" : "desc" } as const;

		const skip = (page - 1) * pageSize;

		const [total, rawImages, totalAll, authentic, flagged, pending] = await Promise.all([
			prisma.uploadedImage.count({ where }),
			prisma.uploadedImage.findMany({
				where,
				include: { result: true },
				orderBy,
				skip,
				take: pageSize,
			}),
			prisma.uploadedImage.count({ where: { userId: session.userId } }),
			prisma.uploadedImage.count({
				where: { userId: session.userId, result: { is: { label: "Authentic" } } },
			}),
			prisma.uploadedImage.count({
				where: { userId: session.userId, result: { is: { label: { not: "Authentic" } } } },
			}),
			prisma.uploadedImage.count({
				where: { userId: session.userId, result: { is: null } },
			}),
		]);

		const images =
			sort === "score-high"
				? rawImages.sort((a, b) => (b.result?.score ?? -1) - (a.result?.score ?? -1))
				: sort === "score-low"
					? rawImages.sort((a, b) => (a.result?.score ?? 999) - (b.result?.score ?? 999))
					: rawImages;

		const totalPages = Math.max(1, Math.ceil(total / pageSize));

		return NextResponse.json({
			images,
			pagination: {
				page,
				pageSize,
				total,
				totalPages,
				hasPreviousPage: page > 1,
				hasNextPage: page < totalPages,
			},
			stats: {
				total: totalAll,
				authentic,
				flagged,
				pending,
			},
		});
	} catch (error) {
		console.error("[UPLOADS_LIST_ERROR]", error);
		return NextResponse.json(
			{ error: "Internal server error" },
			{ status: 500 },
		);
	}
}
