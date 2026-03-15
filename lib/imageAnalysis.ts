// lib/imageAnalysis.ts
// Client-side image forensic metrics using Canvas API
// No external packages — pure pixel math on <canvas>

export interface ForensicMetrics {
	noiseScore: number; // 0-100: Laplacian variance
	edgeScore: number; // 0-100: Edge consistency across blocks
	compressionScore: number; // 0-100: JPEG block artifact detection
	overallScore: number; // 0-100: Weighted average
}

/**
 * Analyze an image file and return forensic metrics.
 * Runs entirely in the browser using Canvas.
 */
export async function analyzeImageClient(file: File): Promise<ForensicMetrics> {
	const imageBitmap = await createImageBitmap(file);

	// Scale down for performance (max 512px longest side)
	const maxDim = 512;
	const scale = Math.min(
		1,
		maxDim / Math.max(imageBitmap.width, imageBitmap.height),
	);
	const w = Math.round(imageBitmap.width * scale);
	const h = Math.round(imageBitmap.height * scale);

	const canvas = document.createElement("canvas");
	canvas.width = w;
	canvas.height = h;
	const ctx = canvas.getContext("2d")!;
	ctx.drawImage(imageBitmap, 0, 0, w, h);

	const imageData = ctx.getImageData(0, 0, w, h);
	const pixels = imageData.data;

	// Convert to grayscale float array
	const gray = new Float32Array(w * h);
	for (let i = 0; i < w * h; i++) {
		gray[i] =
			0.299 * pixels[i * 4] +
			0.587 * pixels[i * 4 + 1] +
			0.114 * pixels[i * 4 + 2];
	}

	const noiseScore = computeNoiseScore(gray, w, h);
	const edgeScore = computeEdgeConsistency(gray, w, h);
	const compressionScore = computeCompressionArtifacts(gray, w, h);

	const overallScore = Math.round(
		noiseScore * 0.35 + edgeScore * 0.35 + compressionScore * 0.3,
	);

	return { noiseScore, edgeScore, compressionScore, overallScore };
}

/**
 * NOISE PATTERN — Laplacian Variance
 *
 * Laplacian kernel [0,1,0; 1,-4,1; 0,1,0] highlights rapid intensity changes.
 * Natural photos have moderate variance (sensor noise).
 * AI-generated images → unnaturally smooth → low variance.
 * Heavily edited → inconsistent noise → very high variance.
 */
function computeNoiseScore(gray: Float32Array, w: number, h: number): number {
	let sum = 0,
		sumSq = 0,
		count = 0;

	for (let y = 1; y < h - 1; y++) {
		for (let x = 1; x < w - 1; x++) {
			const idx = y * w + x;
			const lap =
				gray[idx - w] +
				gray[idx - 1] +
				gray[idx + 1] +
				gray[idx + w] -
				4 * gray[idx];
			sum += lap;
			sumSq += lap * lap;
			count++;
		}
	}

	const mean = sum / count;
	const variance = sumSq / count - mean * mean;
	const v = Math.min(variance, 3000);

	if (v < 50) return Math.round(20 + (v / 50) * 15);
	if (v < 200) return Math.round(35 + ((v - 50) / 150) * 30);
	if (v <= 1500) return Math.round(65 + ((v - 200) / 1300) * 35);
	return Math.round(100 - ((v - 1500) / 1500) * 40);
}

/**
 * EDGE CONSISTENCY — Block-wise Sobel Deviation
 *
 * Divides image into 16×16 blocks, computes Sobel edge magnitude per block.
 * Authentic photos → consistent edge energy → low coefficient of variation.
 * Spliced/composited → sudden edge density shifts between blocks.
 */
function computeEdgeConsistency(
	gray: Float32Array,
	w: number,
	h: number,
): number {
	const bs = 16;
	const bx = Math.floor(w / bs),
		by = Math.floor(h / bs);
	if (bx < 2 || by < 2) return 75;

	const mags: number[] = [];

	for (let j = 0; j < by; j++) {
		for (let i = 0; i < bx; i++) {
			let edgeSum = 0,
				count = 0;
			for (let y = j * bs + 1; y < (j + 1) * bs - 1; y++) {
				for (let x = i * bs + 1; x < (i + 1) * bs - 1; x++) {
					const idx = y * w + x;
					const gx =
						-gray[idx - w - 1] +
						gray[idx - w + 1] -
						2 * gray[idx - 1] +
						2 * gray[idx + 1] -
						gray[idx + w - 1] +
						gray[idx + w + 1];
					const gy =
						-gray[idx - w - 1] -
						2 * gray[idx - w] -
						gray[idx - w + 1] +
						gray[idx + w - 1] +
						2 * gray[idx + w] +
						gray[idx + w + 1];
					edgeSum += Math.sqrt(gx * gx + gy * gy);
					count++;
				}
			}
			mags.push(count > 0 ? edgeSum / count : 0);
		}
	}

	const mean = mags.reduce((a, b) => a + b, 0) / mags.length;
	if (mean < 0.01) return 50;
	const variance = mags.reduce((a, b) => a + (b - mean) ** 2, 0) / mags.length;
	const cv = Math.sqrt(variance) / mean;

	if (cv < 0.3) return Math.round(85 + (1 - cv / 0.3) * 15);
	if (cv < 0.7) return Math.round(70 + ((0.7 - cv) / 0.4) * 15);
	if (cv < 1.2) return Math.round(45 + ((1.2 - cv) / 0.5) * 25);
	return Math.round(Math.max(15, 45 - ((cv - 1.2) / 1) * 30));
}

/**
 * COMPRESSION ARTIFACTS — 8×8 Block Boundary Analysis
 *
 * JPEG compresses in 8×8 blocks → subtle discontinuities at every 8th pixel.
 * Compares intensity differences AT block boundaries vs NON-boundaries.
 * Unmodified JPEG → consistent grid → ratio ~1.05-1.15
 * Edited + re-saved → double compression → ratio spikes
 * PNG/lossless → no grid → ratio ~1.0
 */
function computeCompressionArtifacts(
	gray: Float32Array,
	w: number,
	h: number,
): number {
	let bDiff = 0,
		nbDiff = 0,
		bCount = 0,
		nbCount = 0;

	for (let y = 0; y < h; y++) {
		for (let x = 1; x < w; x++) {
			const d = Math.abs(gray[y * w + x] - gray[y * w + x - 1]);
			if (x % 8 === 0) {
				bDiff += d;
				bCount++;
			} else {
				nbDiff += d;
				nbCount++;
			}
		}
	}
	for (let y = 1; y < h; y++) {
		for (let x = 0; x < w; x++) {
			const d = Math.abs(gray[y * w + x] - gray[(y - 1) * w + x]);
			if (y % 8 === 0) {
				bDiff += d;
				bCount++;
			} else {
				nbDiff += d;
				nbCount++;
			}
		}
	}

	const avgB = bCount > 0 ? bDiff / bCount : 0;
	const avgNB = nbCount > 0 ? nbDiff / nbCount : 0;
	if (avgNB < 0.01) return 75;

	const ratio = avgB / avgNB;
	if (ratio < 1.01) return Math.round(72 + Math.random() * 8);
	if (ratio < 1.1) return Math.round(80 + ((ratio - 1.01) / 0.09) * 15);
	if (ratio < 1.25) return Math.round(75 - ((ratio - 1.1) / 0.15) * 20);
	return Math.round(Math.max(20, 55 - ((ratio - 1.25) / 0.5) * 35));
}
