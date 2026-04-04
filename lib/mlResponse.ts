export interface SensorNoiseAnalysis {
	noise_score: number;
	noise_interpretation: string;
	prnu_score: number;
	prnu_interpretation: string;
}

export interface UpsamplingAnalysis {
	upsampling_score: number;
	upsampling_interpretation: string;
}

export interface LandmarkAnalysis {
	landmark_score: number;
	landmark_interpretation: string;
}

export interface TextureAnalysis {
	texture_score: number;
	texture_interpretation: string;
}

export interface MLResponse {
	prediction: string;
	confidence: number;
	detection_reliability: string;
	sha256_hash: string;
	explanation: string;
	metadata: Record<string, string> | null;
	gradcam: string | null;
	ela_score: number;
	ela_interpretation: string;
	ela_image: string | null;
	sensor_noise: SensorNoiseAnalysis | null;
	noise_image: string | null;
	upsampling_analysis: UpsamplingAnalysis | null;
	upsampling_image: string | null;
	landmark_analysis: LandmarkAnalysis | null;
	texture_analysis: TextureAnalysis | null;
	face_detected: boolean;
}

export const AUTHENTIC_LABEL_QUERY_VALUES = [
	"AUTHENTIC",
	"AUTHENTIC IMAGE",
	"REAL",
	"REAL IMAGE",
	"REAL-IMAGE",
	"REAL_IMAGE",
	"GENUINE",
	"ORIGINAL",
] as const;

export function normalizePredictionLabel(value: string | null | undefined) {
	return (value || "")
		.trim()
		.replace(/[_-]+/g, " ")
		.replace(/\s+/g, " ")
		.toUpperCase();
}

export function isAuthenticPrediction(value: string | null | undefined) {
	const normalized = normalizePredictionLabel(value);
	return (
		normalized === "AUTHENTIC" ||
		normalized === "AUTHENTIC IMAGE" ||
		normalized === "REAL" ||
		normalized === "REAL IMAGE" ||
		normalized === "GENUINE" ||
		normalized === "ORIGINAL"
	);
}

export function normalizeImageSource(src: string | null | undefined) {
	if (!src) return null;
	const trimmed = src.trim();
	if (!trimmed) return null;
	if (trimmed.startsWith("data:image/")) return trimmed.replace(/\s+/g, "");
	return `data:image/png;base64,${trimmed.replace(/\s+/g, "")}`;
}

export function hasRichMetadata(
	metadata: Record<string, string> | null | undefined,
) {
	if (!metadata) return false;
	const keys = Object.keys(metadata);
	if (keys.length === 0) return false;
	if (
		keys.length === 1 &&
		(metadata.info || "").toLowerCase().includes("no")
	) {
		return false;
	}
	return true;
}

export function toStoredScore(confidence: number | null | undefined) {
	if (typeof confidence !== "number" || Number.isNaN(confidence)) return 0;
	const normalized = confidence <= 1 ? confidence * 100 : confidence;
	return Math.max(0, Math.min(100, Math.round(normalized)));
}
