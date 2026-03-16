// app/api/analyze/route.ts
import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function POST(req: Request) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const {
      imageId, score, label, details,
      gradcam, compressionScore, noiseScore, edgeScore,
    } = await req.json();

    if (!imageId || score === undefined || !label || !details) {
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

    const result = await prisma.analysisResult.upsert({
      where: { imageId },
      update: {
        score, label, details,
        gradcam: gradcam ?? null,
        compressionScore: compressionScore ?? null,
        noiseScore: noiseScore ?? null,
        edgeScore: edgeScore ?? null,
      },
      create: {
        score, label, details,
        gradcam: gradcam ?? null,
        compressionScore: compressionScore ?? null,
        noiseScore: noiseScore ?? null,
        edgeScore: edgeScore ?? null,
        imageId,
      },
    });

    return NextResponse.json({ message: "Analysis saved", result });
  } catch (error) {
    console.error("[ANALYZE_ERROR]", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}