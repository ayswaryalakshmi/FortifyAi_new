// app/api/extension/detect/route.ts
// ═══════════════════════════════════════════════════════════
// Extension endpoint — sends image to Django ML model ONLY
// No external API calls. Uses your custom EfficientNet-B3.
//
// Called by: Chrome Extension
// Auth: X-Extension-Key header
// Returns: prediction, confidence, explanation, gradcam
// ═══════════════════════════════════════════════════════════

import { NextResponse } from "next/server";

const EXTENSION_KEY = process.env.EXTENSION_API_KEY || "fortifyai-ext-2024";
const DJANGO_URL = process.env.DJANGO_ML_URL || "http://127.0.0.1:8000/api/predict/";

export async function POST(req: Request) {
  try {
    // ── Verify extension API key ──
    const extKey = req.headers.get("x-extension-key");
    if (extKey !== EXTENSION_KEY) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const formData = await req.formData();
    const file = formData.get("image") as File | null;
    const imageUrl = formData.get("imageUrl") as string | null;

    // ── Get image (file upload or URL fetch) ──
    let imageBlob: File | Blob;

    if (file && file.size > 0) {
      imageBlob = file;
    } else if (imageUrl) {
      const imgRes = await fetch(imageUrl, {
        headers: { "User-Agent": "FortifyAI-Extension/1.0" },
      });
      if (!imgRes.ok) {
        return NextResponse.json(
          { error: "Failed to fetch image from URL" },
          { status: 400 },
        );
      }
      imageBlob = await imgRes.blob();
    } else {
      return NextResponse.json(
        { error: "No image provided. Send 'image' file or 'imageUrl'." },
        { status: 400 },
      );
    }

    // ── Send to Django ML model ──
    const mlForm = new FormData();
    mlForm.append("image", imageBlob, "image.jpg");

    const mlRes = await fetch(DJANGO_URL, {
      method: "POST",
      body: mlForm,
    });

    if (!mlRes.ok) {
      return NextResponse.json(
        { error: "ML model server not responding. Make sure Django is running." },
        { status: 502 },
      );
    }

    const mlData = await mlRes.json();

    if (!mlData.prediction) {
      return NextResponse.json(
        { error: "ML model returned invalid response" },
        { status: 502 },
      );
    }

    // ── Build response ──
    const prediction = mlData.prediction; // "Authentic" | "Fake" | "Manipulated" etc.
    const rawConfidence = mlData.confidence ?? 0; // 0-1 float
    const confidence = typeof rawConfidence === "number" && rawConfidence <= 1
      ? Math.round(rawConfidence * 100)
      : Math.round(rawConfidence);
    const explanation = mlData.explanation || Model verdict: ${prediction} at ${confidence}% confidence.;
    const gradcam = mlData.gradcam || null;

    return NextResponse.json({
      label: prediction,
      confidence,
      details: explanation,
      gradcam: gradcam ? data:image/png;base64,${gradcam} : null,
    });
  } catch (error) {
    console.error("[EXTENSION_DETECT]", error);
    return NextResponse.json(
      { error: "Detection service error. Is the Django server running?" },
      { status: 500 },
    );
  }
}