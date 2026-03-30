// app/api/admin/graphs/route.ts
// Admin API — graph data (weekly + overall growth)

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyAdminFromRequest } from "@/lib/admin-auth";

export async function GET(req: Request) {
  const authError = await verifyAdminFromRequest(req);
  if (authError) return authError;

  try {
    const days = 7;
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const [
      recentUsers,
      recentUploads,
      allUsers,
      allUploads,
      analyses,
    ] = await Promise.all([
      prisma.user.findMany({
        where: { createdAt: { gte: startDate } },
        select: { createdAt: true },
        orderBy: { createdAt: "asc" },
      }),
      prisma.uploadedImage.findMany({
        where: { createdAt: { gte: startDate } },
        select: { createdAt: true },
        orderBy: { createdAt: "asc" },
      }),
      prisma.user.findMany({
        select: { createdAt: true },
        orderBy: { createdAt: "asc" },
      }),
      prisma.uploadedImage.findMany({
        select: { createdAt: true },
        orderBy: { createdAt: "asc" },
      }),
      prisma.analysisResult.findMany({
        select: { score: true, label: true },
      }),
    ]);

    // ── Build last 7 days labels ──────────────────────
    const labels: string[] = [];
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      labels.push(d.toLocaleDateString("en-US", { month: "short", day: "numeric" }));
    }

    const countPerDay = (items: { createdAt: Date }[]) => {
      return labels.map((label) => {
        const count = items.filter((item) => {
          const label2 = new Date(item.createdAt).toLocaleDateString("en-US", {
            month: "short", day: "numeric",
          });
          return label2 === label;
        }).length;
        return { date: label, count };
      });
    };

    // ── Overall growth — cumulative by month ─────────
    const buildOverallGrowth = (
      users: { createdAt: Date }[],
      uploads: { createdAt: Date }[]
    ) => {
      const toMonthKey = (d: Date) =>
        d.toLocaleDateString("en-US", { month: "short", year: "numeric" });

      const monthSet = new Set<string>();
      users.forEach((u) => monthSet.add(toMonthKey(new Date(u.createdAt))));
      uploads.forEach((u) => monthSet.add(toMonthKey(new Date(u.createdAt))));

    //   if (monthSet.size === 0) {
        for (let i = 5; i >= 0; i--) {
          const d = new Date();
          d.setMonth(d.getMonth() - i);
          monthSet.add(toMonthKey(d));
        }
    //   }

      const sortedMonths = Array.from(monthSet).sort(
        (a, b) => new Date(a).getTime() - new Date(b).getTime()
      );

      let totalUsers = 0;
      let totalUploads = 0;

      return sortedMonths.map((month) => {
        totalUsers += users.filter(
          (u) => toMonthKey(new Date(u.createdAt)) === month
        ).length;
        totalUploads += uploads.filter(
          (u) => toMonthKey(new Date(u.createdAt)) === month
        ).length;
        return { month, users: totalUsers, uploads: totalUploads };
      });
    };

    // ── Score distribution ────────────────────────────
    const high   = analyses.filter((a) => a.score >= 70).length;
    const medium = analyses.filter((a) => a.score >= 40 && a.score < 70).length;
    const low    = analyses.filter((a) => a.score < 40).length;

    return NextResponse.json({
      userGrowth:    countPerDay(recentUsers),
      uploadGrowth:  countPerDay(recentUploads),
      overallGrowth: buildOverallGrowth(allUsers, allUploads),
      scoreDistribution: [
        { label: "High Risk",   value: high,   color: "#ff3366" },
        { label: "Medium Risk", value: medium, color: "#ffaa00" },
        { label: "Low Risk",    value: low,    color: "#00ff88" },
      ],
    });
  } catch (error) {
    console.error("[ADMIN_GRAPHS_ERROR]", error);
    return NextResponse.json({ error: "Failed to fetch graph data" }, { status: 500 });
  }
}
