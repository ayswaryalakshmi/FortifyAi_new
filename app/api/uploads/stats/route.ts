import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { withUploadsCache } from "@/lib/uploadsCache";
import type { Prisma } from "@prisma/client";
import { AUTHENTIC_LABEL_QUERY_VALUES } from "@/lib/mlResponse";

const authenticResultWhere: Prisma.AnalysisResultWhereInput = {
	OR: AUTHENTIC_LABEL_QUERY_VALUES.map((label) => ({
		label: {
			equals: label,
			mode: "insensitive",
		},
	})),
};

export async function GET() {
	try {
		const session = await getSession();
		if (!session) {
			return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
		}

		const stats = await withUploadsCache({
			userId: session.userId,
			kind: "stats",
			key: "summary",
			ttlSeconds: 30,
			loader: async () => {
				const [total, authentic, flagged, pending] = await Promise.all([
					prisma.uploadedImage.count({ where: { userId: session.userId } }),
					prisma.uploadedImage.count({
						where: {
							userId: session.userId,
							result: { is: authenticResultWhere },
						},
					}),
					prisma.uploadedImage.count({
						where: {
							userId: session.userId,
							result: { is: { NOT: authenticResultWhere } },
						},
					}),
					prisma.uploadedImage.count({
						where: { userId: session.userId, result: { is: null } },
					}),
				]);

				return { total, authentic, flagged, pending };
			},
		});

		return NextResponse.json({ stats });
	} catch (error) {
		console.error("[UPLOADS_STATS_ERROR]", error);
		return NextResponse.json(
			{ error: "Internal server error" },
			{ status: 500 },
		);
	}
}
