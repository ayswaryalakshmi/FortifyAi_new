// app/api/analyze/route.ts
import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import { invalidateUploadsCache } from "@/lib/uploadsCache";

export async function POST(req: Request) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const {
      imageId, score, label, details,
      gradcam, compressionScore, noiseScore, edgeScore, mlResponse,
    } = await req.json();

    const normalizedScore = Math.round(Number(score));
    const serializedMlResponse =
      mlResponse && typeof mlResponse === "object"
        ? (mlResponse as Prisma.InputJsonValue)
        : undefined;

    if (
      !imageId ||
      !Number.isFinite(normalizedScore) ||
      !label ||
      !details
    ) {
      return NextResponse.json(
        { error: "Missing analysis data" },
        { status: 400 }
      );
    }

    const image = await prisma.uploadedImage.findFirst({
      where: { id: imageId, userId: session.userId },
    });

    if (!image) {
      return NextResponse.json(
        { error: "Image not found" },
        { status: 404 }
      );
    }

    const updateData: Prisma.AnalysisResultUncheckedUpdateInput = {
      score: normalizedScore,
      label,
      details,
      gradcam: gradcam ?? null,
      ...(serializedMlResponse !== undefined
        ? { mlResponse: serializedMlResponse }
        : {}),
      compressionScore: compressionScore ?? null,
      noiseScore: noiseScore ?? null,
      edgeScore: edgeScore ?? null,
    } as unknown as Prisma.AnalysisResultUncheckedUpdateInput;

    const createData: Prisma.AnalysisResultUncheckedCreateInput = {
      score: normalizedScore,
      label,
      details,
      gradcam: gradcam ?? null,
      ...(serializedMlResponse !== undefined
        ? { mlResponse: serializedMlResponse }
        : {}),
      compressionScore: compressionScore ?? null,
      noiseScore: noiseScore ?? null,
      edgeScore: edgeScore ?? null,
      imageId,
    } as unknown as Prisma.AnalysisResultUncheckedCreateInput;

    const result = await prisma.analysisResult.upsert({
      where: { imageId },
      update: updateData,
      create: createData,
    });
    await invalidateUploadsCache(session.userId);

    return NextResponse.json({ message: "Analysis saved", result });
  } catch (error) {
    console.error("[ANALYZE_ERROR]", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
