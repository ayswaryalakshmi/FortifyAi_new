// app/api/extension/detect/route.ts
// Extension endpoint — forwards to Django model, returns full forensic data
// No external APIs. Your custom EfficientNet-B3 + forensic modules only.

import { NextResponse } from "next/server";

const EXTENSION_KEY = process.env.EXTENSION_API_KEY || "fortifyai-ext-2024";
const DJANGO_URL =
	process.env.DJANGO_ML_URL || "http://127.0.0.1:8000/api/predict/";

export async function POST(req: Request) {
	try {
		const extKey = req.headers.get("x-extension-key");
		if (extKey !== EXTENSION_KEY) {
			return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
		}

		const formData = await req.formData();
		const file = formData.get("image") as File | null;
		const imageUrl = formData.get("imageUrl") as string | null;

		let imageBlob: File | Blob;

		if (file && file.size > 0) {
			imageBlob = file;
		} else if (imageUrl) {
			const imgRes = await fetch(imageUrl, {
				headers: { "User-Agent": "FortifyAI-Extension/2.0" },
			});
			if (!imgRes.ok)
				return NextResponse.json(
					{ error: "Failed to fetch image from URL" },
					{ status: 400 },
				);
			imageBlob = await imgRes.blob();
		} else {
			return NextResponse.json(
				{ error: "No image provided" },
				{ status: 400 },
			);
		}

		const mlForm = new FormData();
		mlForm.append("image", imageBlob, "image.jpg");

		const mlRes = await fetch(DJANGO_URL, { method: "POST", body: mlForm });

		if (!mlRes.ok) {
			return NextResponse.json(
				{
					error: "ML server not responding. Start Django with: python manage.py runserver",
				},
				{ status: 502 },
			);
		}

		const ml = await mlRes.json();

		if (!ml.prediction) {
			return NextResponse.json(
				{ error: "ML model returned invalid response" },
				{ status: 502 },
			);
		}

		// Pass through the full Django response to the extension
		return NextResponse.json({
			prediction: ml.prediction,
			confidence: ml.confidence,
			detection_reliability: ml.detection_reliability,
			explanation: ml.explanation,
			sha256_hash: ml.sha256_hash,
			face_detected: ml.face_detected,
			gradcam: ml.gradcam || null,
			ela_image: ml.ela_image || null,
			noise_image: ml.noise_image || null,
			upsampling_image: ml.upsampling_image || null,
			ela_score: ml.ela_score,
			ela_interpretation: ml.ela_interpretation,
			sensor_noise: ml.sensor_noise,
			upsampling_analysis: ml.upsampling_analysis,
			landmark_analysis: ml.landmark_analysis,
			texture_analysis: ml.texture_analysis,
		});
	} catch (error) {
		console.error("[EXTENSION_DETECT]", error);
		return NextResponse.json(
			{ error: "Detection service error. Is Django running?" },
			{ status: 500 },
		);
	}
}
