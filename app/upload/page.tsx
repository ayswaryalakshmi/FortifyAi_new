// app/upload/page.tsx
// Full forensic analysis display — shows all data from Django ML pipeline
// Includes: verdict, reliability, forensic modules with artifact images, metadata, gradcam

"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { toast } from "react-toastify";
import gsap from "gsap";
import Link from "next/link";
import { analyzeImageClient, type ForensicMetrics } from "@/lib/imageAnalysis";
import {
	isAuthenticPrediction,
	type MLResponse,
	hasRichMetadata,
	normalizeImageSource,
	toStoredScore,
} from "@/lib/mlResponse";

interface SavedUpload {
	id: string;
	filename: string;
	url: string;
	size: number;
	mimeType: string;
	createdAt?: string;
}

function InfoTooltip({ text }: { text: string }) {
	const [show, setShow] = useState(false);
	return (
		<span className="relative inline-block align-middle">
			<button
				type="button"
				onMouseEnter={() => setShow(true)}
				onMouseLeave={() => setShow(false)}
				onClick={(e) => {
					e.stopPropagation();
					setShow(!show);
				}}
				className="ml-1.5 w-3.5 h-3.5 rounded-full border border-fortify-muted/30 text-fortify-muted/50 hover:text-fortify-accent hover:border-fortify-accent/40 transition-colors inline-flex items-center justify-center text-[9px] font-mono leading-none"
				aria-label="More info">
				?
			</button>
			{show && (
				<span className="absolute z-50 bottom-full left-1/2 -translate-x-1/2 mb-2.5 w-60 px-3 py-2.5 rounded-lg bg-fortify-surface border border-fortify-border shadow-2xl text-[11px] font-body text-fortify-text/80 leading-relaxed pointer-events-none">
					{text}
					<span className="absolute top-full left-1/2 -translate-x-1/2 w-2 h-2 bg-fortify-surface border-r border-b border-fortify-border rotate-45 -mt-1" />
				</span>
			)}
		</span>
	);
}

function ForensicImage({ src, alt }: { src: string | null; alt: string }) {
	const imageSrc = normalizeImageSource(src);
	if (!imageSrc) return null;
	return (
		<div className="mt-2 font-mono text-[10px] text-fortify-accent/80">
			{alt} available in artifact gallery below
		</div>
	);
}

const FORENSIC_INFO: Record<string, string> = {
	ela: "Error Level Analysis — re-compresses the image and measures pixel differences. Manipulated regions show inconsistent compression levels.",
	noise: "Measures high-frequency sensor noise using Laplacian variance. Real photos have natural noise patterns. AI images tend to be unnaturally smooth.",
	prnu: "Photo Response Non-Uniformity — detects the unique sensor fingerprint from the camera. Synthetic images lack this fingerprint.",
	upsampling:
		"Detects GAN upsampling artifacts — periodic patterns left by neural network upscaling layers used in face generation.",
	landmark:
		"Analyzes facial landmark geometry consistency. Deepfakes often have subtle misalignments in eye, nose, and mouth positioning.",
	texture:
		"GLCM texture analysis — examines micro-texture patterns. Synthetic faces often have unnaturally uniform or repetitive textures.",
	compression:
		"Detects JPEG 8x8 block boundary artifacts. Edited images show double-compression or misaligned grids.",
	edge: "Analyzes edge energy distribution using Sobel operators. Spliced images show sudden density shifts between regions.",
	metadata:
		"EXIF and structural metadata extracted from the image. Authentic photos contain rich metadata; AI-generated or edited images often have missing or stripped fields.",
};

export default function UploadPage() {
	const containerRef = useRef<HTMLDivElement>(null);
	const dropZoneRef = useRef<HTMLDivElement>(null);
	const resultRef = useRef<HTMLDivElement>(null);

	const [image, setImage] = useState<File | null>(null);
	const [preview, setPreview] = useState<string | null>(null);
	const [isDragOver, setIsDragOver] = useState(false);
	const [isUploading, setIsUploading] = useState(false);
	const [isAnalyzing, setIsAnalyzing] = useState(false);
	const [uploadProgress, setUploadProgress] = useState(0);
	const [mlResult, setMlResult] = useState<MLResponse | null>(null);
	const [forensicMetrics, setForensicMetrics] =
		useState<ForensicMetrics | null>(null);
	const [savedUpload, setSavedUpload] = useState<SavedUpload | null>(null);

	useEffect(() => {
		if (mlResult && resultRef.current) {
			gsap.fromTo(
				resultRef.current,
				{ y: 40, opacity: 0, scale: 0.95 },
				{ y: 0, opacity: 1, scale: 1, duration: 0.8, ease: "power3.out" },
			);
		}
	}, [mlResult]);

	useEffect(() => {
		const ctx = gsap.context(() => {
			gsap.fromTo(
				".upload-fade",
				{ y: 30, opacity: 0 },
				{
					y: 0,
					opacity: 1,
					stagger: 0.1,
					duration: 0.6,
					ease: "power3.out",
				},
			);
		}, containerRef);
		return () => ctx.revert();
	}, []);

	const handleFile = useCallback((file: File) => {
		const allowedTypes = [
			"image/jpeg",
			"image/jpg",
			"image/png",
			"image/webp",
			"image/gif",
		];
		if (!allowedTypes.includes(file.type)) {
			toast.error("Only JPEG, PNG, WebP, and GIF files are allowed");
			return;
		}
		if (file.size > 10 * 1024 * 1024) {
			toast.error("File size must be under 10MB");
			return;
		}
		setImage(file);
		setMlResult(null);
		setForensicMetrics(null);
		setSavedUpload(null);
		const reader = new FileReader();
		reader.onload = (e) => setPreview(e.target?.result as string);
		reader.readAsDataURL(file);
		setTimeout(() => {
			gsap.fromTo(
				".preview-container",
				{ scale: 0.95, opacity: 0 },
				{ scale: 1, opacity: 1, duration: 0.5, ease: "back.out(1.5)" },
			);
		}, 50);
	}, []);

	const handleDragOver = useCallback((e: React.DragEvent) => {
		e.preventDefault();
		setIsDragOver(true);
	}, []);
	const handleDragLeave = useCallback((e: React.DragEvent) => {
		e.preventDefault();
		setIsDragOver(false);
	}, []);
	const handleDrop = useCallback(
		(e: React.DragEvent) => {
			e.preventDefault();
			setIsDragOver(false);
			const file = e.dataTransfer.files[0];
			if (file) handleFile(file);
		},
		[handleFile],
	);

	const handleUpload = async () => {
		if (!image) return;
		setIsUploading(true);
		setUploadProgress(5);
		try {
			setUploadProgress(10);
			const clientMetrics = await analyzeImageClient(image);
			setForensicMetrics(clientMetrics);

			const saveFormData = new FormData();
			saveFormData.append("image", image);
			setUploadProgress(20);
			const saveRes = await fetch("/api/upload", {
				method: "POST",
				body: saveFormData,
			});
			const saveData = await saveRes.json();
			if (!saveRes.ok) {
				toast.error(saveData.error || "Failed to save image");
				setIsUploading(false);
				return;
			}
			const savedImageId = saveData.image.id;
			setSavedUpload(saveData.image);
			setUploadProgress(40);
			toast.success("Image saved!");

			setIsAnalyzing(true);
			gsap.to(".scan-overlay", {
				y: "100%",
				duration: 2,
				ease: "linear",
				repeat: 0,
			});
			const mlFormData = new FormData();
			mlFormData.append("image", image);
			setUploadProgress(60);
			const mlRes = await fetch("http://127.0.0.1:8000/api/predict/", {
				method: "POST",
				body: mlFormData,
			});
			setUploadProgress(80);
			const mlData = await mlRes.json();
			if (!mlRes.ok) {
				toast.error("ML analysis failed");
				setIsUploading(false);
				setIsAnalyzing(false);
				return;
			}
			setUploadProgress(100);
			setMlResult(mlData);

			await fetch("/api/analyze", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					imageId: savedImageId,
					score: toStoredScore(mlData.confidence),
					label: mlData.prediction,
					details: mlData.explanation,
					gradcam: mlData.gradcam ?? null,
					compressionScore: clientMetrics.compressionScore,
					noiseScore: clientMetrics.noiseScore,
					edgeScore: clientMetrics.edgeScore,
					mlResponse: mlData,
				}),
			}).catch(() => {});

			toast.success("Analysis complete!");
			setIsUploading(false);
			setIsAnalyzing(false);
		} catch (err) {
			console.error(err);
			toast.error("Server error. Is the ML server running?");
			setIsUploading(false);
			setIsAnalyzing(false);
		}
	};

	const handleReset = () => {
		const el = document.querySelector(".preview-container");
		if (el) {
			gsap.to(el, {
				scale: 0.95,
				opacity: 0,
				duration: 0.3,
				onComplete: () => resetState(),
			});
		} else {
			resetState();
		}
	};
	const resetState = () => {
		setImage(null);
		setPreview(null);
		setMlResult(null);
		setUploadProgress(0);
		setForensicMetrics(null);
		setSavedUpload(null);
		setIsUploading(false);
		setIsAnalyzing(false);
		requestAnimationFrame(() => {
			const dz = dropZoneRef.current;
			if (dz)
				gsap.fromTo(
					dz,
					{ scale: 0.95, opacity: 0 },
					{ scale: 1, opacity: 1, duration: 0.4, ease: "power3.out" },
				);
		});
	};

	const isAuthentic = isAuthenticPrediction(mlResult?.prediction);
	const formatSize = (bytes: number) => {
		if (bytes < 1024) return `${bytes} B`;
		if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
		return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
	};
	const uploadDate = savedUpload?.createdAt
		? new Date(savedUpload.createdAt).toLocaleDateString()
		: image
			? new Date().toLocaleDateString()
			: "--";
	const fileMeta = image
		? [
				{ label: "Filename", value: image.name },
				{
					label: "File Size",
					value: savedUpload ? formatSize(savedUpload.size) : formatSize(image.size),
				},
				{
					label: "Format",
					value:
						(savedUpload?.mimeType ?? image.type)?.split("/")[1]?.toUpperCase() ||
						"Unknown",
				},
				{ label: "Upload Date", value: uploadDate },
				{
					label: "Image ID",
					value: savedUpload?.id ? savedUpload.id.slice(-8).toUpperCase() : "--",
				},
				{ label: "Analysis Status", value: mlResult ? "Complete" : "Pending" },
			]
		: [];
	const handleExportJSON = () => {
		if (!image || !mlResult) return;
		const report = {
			image: {
				id: savedUpload?.id ?? null,
				filename: savedUpload?.filename ?? image.name,
				url: savedUpload?.url ?? preview,
				size: savedUpload?.size ?? image.size,
				mimeType: savedUpload?.mimeType ?? image.type,
				createdAt: savedUpload?.createdAt ?? new Date().toISOString(),
			},
			result: {
				score: toStoredScore(mlResult.confidence),
				label: mlResult.prediction,
				details: mlResult.explanation,
				mlResponse: mlResult,
				forensicMetrics,
			},
		};

		const blob = new Blob([JSON.stringify(report, null, 2)], {
			type: "application/json",
		});
		const url = URL.createObjectURL(blob);
		const a = document.createElement("a");
		a.href = url;
		a.download = `FortifyAI_Report_${(savedUpload?.id ?? image.name).slice(-8)}.json`;
		document.body.appendChild(a);
		a.click();
		a.remove();
		URL.revokeObjectURL(url);
		toast.success("JSON exported!");
	};
	const scoreColor = (score?: number, invert = false) => {
		const raw = typeof score === "number" ? score : 0;
		const val = invert ? 100 - raw : raw;
		if (val >= 70) return "#00ff88";
		if (val >= 40) return "#ffaa00";
		return "#ff3366";
	};
	const richMetadata = hasRichMetadata(mlResult?.metadata);
	const bottomArtifacts = [
		{
			title: "Grad-CAM Attention",
			badge: "EfficientNet-B3",
			description:
				"Neural attention heatmap showing the regions most responsible for the model's decision.",
			src: normalizeImageSource(mlResult?.gradcam),
		},
		{
			title: "ELA Artifact",
			badge: "Error Level Analysis",
			description:
				"Compression-difference map used to reveal edited or synthetically reconstructed regions.",
			src: normalizeImageSource(mlResult?.ela_image),
		},
		{
			title: mlResult?.upsampling_image
				? "GAN Upsampling Artifact"
				: "Sensor Noise Artifact",
			badge: mlResult?.upsampling_image ? "GAN Trace" : "Noise Trace",
			description: mlResult?.upsampling_image
				? "Periodic upsampling traces commonly associated with GAN image generation."
				: "Residual sensor-noise view highlighting irregular synthetic patterns.",
			src: normalizeImageSource(
				mlResult?.upsampling_image ?? mlResult?.noise_image,
			),
		},
	].filter(
		(
			artifact,
		): artifact is {
			title: string;
			badge: string;
			description: string;
			src: string;
		} => Boolean(artifact.src),
	);

	return (
		<div ref={containerRef} className="min-h-screen bg-fortify-bg relative">
			<div className="absolute inset-0 grid-bg opacity-50" />

			<nav className="relative z-20 border-b border-fortify-border bg-fortify-surface/80 backdrop-blur-xl">
				<div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
					<Link href="/dashboard" className="flex items-center gap-3">
						<h1 className="font-display text-lg font-bold tracking-wider">
							<span className="text-fortify-text">FORTIFY</span>
							<span className="text-gradient">AI</span>
						</h1>
						<span className="px-2 py-0.5 rounded text-[10px] font-mono bg-fortify-accent/10 text-fortify-accent border border-fortify-accent/20">
							SCAN
						</span>
					</Link>
					<Link
						href="/dashboard"
						className="btn-ghost !py-2 !px-4 !text-xs flex items-center gap-2">
						<svg
							className="w-3.5 h-3.5"
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							strokeWidth="2">
							<path d="M19 12H5M12 19l-7-7 7-7" />
						</svg>
						Dashboard
					</Link>
				</div>
			</nav>

			<main className="relative z-10 max-w-5xl mx-auto px-6 py-10">
				<div className="upload-fade mb-8">
					<h2 className="font-display text-2xl sm:text-3xl font-bold text-fortify-text tracking-tight">
						Image <span className="text-gradient">Forensic Scan</span>
					</h2>
					<p className="font-body text-sm text-fortify-muted mt-1">
						Upload an image to analyze for AI generation or manipulation
						artifacts.
					</p>
				</div>

				<div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
					{/* LEFT: Upload */}
					<div className="upload-fade space-y-6">
						{!preview ? (
							<div
								ref={dropZoneRef}
								onDragOver={handleDragOver}
								onDragLeave={handleDragLeave}
								onDrop={handleDrop}
								className={`glass-card p-8 flex flex-col items-center justify-center min-h-[360px] cursor-pointer transition-all duration-300 ${isDragOver ? "border-fortify-accent bg-fortify-accent/5 shadow-[0_0_30px_rgba(0,229,255,0.15)]" : ""}`}
								onClick={() =>
									document.getElementById("file-input")?.click()
								}>
								<input
									id="file-input"
									type="file"
									accept="image/jpeg,image/jpg,image/png,image/webp,image/gif"
									onChange={(e) =>
										e.target.files?.[0] &&
										handleFile(e.target.files[0])
									}
									className="hidden"
								/>
								<div
									className={`w-20 h-20 rounded-2xl border-2 border-dashed flex items-center justify-center mb-6 transition-all duration-300 ${isDragOver ? "border-fortify-accent text-fortify-accent scale-110" : "border-fortify-border text-fortify-muted"}`}>
									<svg
										className="w-10 h-10"
										viewBox="0 0 24 24"
										fill="none"
										stroke="currentColor"
										strokeWidth="1.5">
										<path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" />
										<polyline points="17 8 12 3 7 8" />
										<line x1="12" y1="3" x2="12" y2="15" />
									</svg>
								</div>
								<p className="font-body text-fortify-text text-center mb-2">
									{isDragOver ? (
										<span className="text-fortify-accent">
											Release to upload
										</span>
									) : (
										"Drag & drop your image here"
									)}
								</p>
								<p className="font-mono text-xs text-fortify-muted">
									or click to browse &bull; JPEG, PNG, WebP, GIF &bull;
									Max 10MB
								</p>
							</div>
						) : (
							<div className="preview-container glass-card overflow-hidden">
								<div className="relative">
									<img
										src={preview}
										alt="Preview"
										className="w-full h-64 object-cover"
									/>
									{isAnalyzing && (
										<div className="absolute inset-0 bg-fortify-bg/30">
											<div
												className="scan-overlay absolute left-0 right-0 h-1"
												style={{
													top: 0,
													background:
														"linear-gradient(180deg, transparent, rgba(0,229,255,0.6), transparent)",
													boxShadow:
														"0 0 40px rgba(0,229,255,0.4)",
												}}
											/>
											<div className="absolute inset-0 flex items-center justify-center">
												<div className="flex flex-col items-center gap-3">
													<div className="w-10 h-10 border-2 border-fortify-accent border-t-transparent rounded-full animate-spin" />
													<span className="font-mono text-xs text-fortify-accent animate-pulse">
														NEURAL FORENSIC ANALYSIS...
													</span>
												</div>
											</div>
										</div>
									)}
								</div>
								<div className="p-4">
									<div className="flex items-center justify-between mb-3">
										<div>
											<p className="font-body text-sm text-fortify-text truncate max-w-[200px]">
												{image?.name}
											</p>
											<p className="font-mono text-xs text-fortify-muted">
												{image &&
													(image.size / 1024 / 1024).toFixed(
														2,
													)}{" "}
												MB &bull;{" "}
												{image?.type.split("/")[1].toUpperCase()}
											</p>
										</div>
										{!isUploading && !isAnalyzing && (
											<button
												onClick={handleReset}
												className="text-fortify-muted hover:text-fortify-danger transition-colors p-1"
												title="Remove">
												<svg
													className="w-5 h-5"
													viewBox="0 0 24 24"
													fill="none"
													stroke="currentColor"
													strokeWidth="2">
													<path d="M18 6L6 18M6 6l12 12" />
												</svg>
											</button>
										)}
									</div>
									{(isUploading || isAnalyzing) && (
										<div className="mb-3">
											<div className="flex justify-between text-xs font-mono text-fortify-muted mb-1">
												<span>
													{isAnalyzing ? "Analyzing" : "Uploading"}
												</span>
												<span>{Math.round(uploadProgress)}%</span>
											</div>
											<div className="h-1.5 rounded-full bg-fortify-border overflow-hidden">
												<div
													className="h-full rounded-full transition-all duration-300"
													style={{
														width: `${uploadProgress}%`,
														background:
															"linear-gradient(90deg, #00e5ff, #00ff88)",
													}}
												/>
											</div>
										</div>
									)}
									{!isUploading && !isAnalyzing && !mlResult && (
										<button
											onClick={handleUpload}
											className="btn-glow w-full !py-2.5 flex items-center justify-center gap-2">
											<svg
												className="w-4 h-4"
												viewBox="0 0 24 24"
												fill="none"
												stroke="currentColor"
												strokeWidth="2">
												<path d="M3 7V5a2 2 0 012-2h2M17 3h2a2 2 0 012 2v2M21 17v2a2 2 0 01-2 2h-2M7 21H5a2 2 0 01-2-2v-2" />
												<circle cx="12" cy="12" r="3" />
											</svg>
											Upload & Analyze
										</button>
									)}
								</div>
							</div>
						)}

						{preview && (
							<div className="glass-card p-6">
								<h3 className="font-display text-xs uppercase tracking-wider text-fortify-muted mb-4">
									File Metadata
								</h3>
								<div className="grid grid-cols-2 gap-4">
									{fileMeta.map((item) => (
										<div
											key={item.label}
											className="py-2 border-b border-fortify-border/50 last:border-0">
											<p className="font-mono text-[10px] text-fortify-muted uppercase tracking-wider mb-0.5">
												{item.label}
											</p>
											<p className="font-body text-sm text-fortify-text truncate">
												{item.value}
											</p>
										</div>
									))}
								</div>
							</div>
						)}

						{mlResult && (
							<div className="glass-card p-4">
								<h3 className="font-display text-xs uppercase tracking-wider text-fortify-muted mb-3">
									Quick Actions
								</h3>
								<div className="space-y-2">
									<button
										onClick={handleReset}
										className="w-full text-left p-3 rounded-lg border border-fortify-border hover:border-fortify-accent/30 hover:bg-fortify-accent/5 transition-all duration-200 text-fortify-text">
										Upload New Scan
									</button>
									<Link
										href="/dashboard"
										className="block w-full p-3 rounded-lg border border-fortify-border hover:border-fortify-accent/30 hover:bg-fortify-accent/5 transition-all duration-200 text-fortify-text">
										View All Scans
									</Link>
									{savedUpload?.id && (
										<Link
											href={`/dashboard/${savedUpload.id}`}
											className="block w-full p-3 rounded-lg border border-fortify-border hover:border-fortify-accent/30 hover:bg-fortify-accent/5 transition-all duration-200 text-fortify-text">
											View Scan Details
										</Link>
									)}
									<button
										onClick={handleExportJSON}
										className="w-full text-left p-3 rounded-lg border border-fortify-border hover:border-fortify-accent/30 hover:bg-fortify-accent/5 transition-all duration-200 text-fortify-text">
										Download JSON Report
									</button>
								</div>
							</div>
						)}
					</div>

					{/* RIGHT: Results */}
					<div className="upload-fade">
						{!mlResult ? (
							<div className="glass-card p-8 min-h-[360px] flex flex-col items-center justify-center">
								<div className="w-16 h-16 rounded-full border border-fortify-border bg-fortify-card flex items-center justify-center mb-4">
									<svg
										className="w-8 h-8 text-fortify-muted"
										viewBox="0 0 24 24"
										fill="none"
										stroke="currentColor"
										strokeWidth="1.5">
										<path d="M12 2L3 7v5c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V7l-9-5z" />
										<path d="M12 8v4M12 16h.01" />
									</svg>
								</div>
								<p className="font-body text-sm text-fortify-muted text-center">
									Upload an image to see forensic analysis results
								</p>
								<p className="font-mono text-xs text-fortify-muted/60 text-center mt-2">
									EfficientNet-B3 + 6 forensic modules
								</p>
							</div>
						) : (
							<div
								ref={resultRef}
								className="glass-card overflow-hidden">
								{/* Verdict */}
								<div
									className={`p-5 border-b ${isAuthentic ? "border-fortify-success/20 bg-fortify-success/5" : "border-fortify-danger/20 bg-fortify-danger/5"}`}>
									<div className="flex items-center justify-between">
										<div className="flex items-center gap-3">
											<div
												className={`w-10 h-10 rounded-full flex items-center justify-center ${isAuthentic ? "bg-fortify-success/20" : "bg-fortify-danger/20"}`}>
												{isAuthentic ? (
													<svg
														className="w-5 h-5 text-fortify-success"
														viewBox="0 0 24 24"
														fill="none"
														stroke="currentColor"
														strokeWidth="2.5">
														<path d="M9 12l2 2 4-4" />
														<circle cx="12" cy="12" r="10" />
													</svg>
												) : (
													<svg
														className="w-5 h-5 text-fortify-danger"
														viewBox="0 0 24 24"
														fill="none"
														stroke="currentColor"
														strokeWidth="2.5">
														<path d="M12 9v4M12 17h.01" />
														<path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
													</svg>
												)}
											</div>
											<div>
												<p className="font-display text-xs uppercase tracking-wider text-fortify-muted">
													Verdict
												</p>
												<p
													className={`font-display text-lg font-bold ${isAuthentic ? "text-fortify-success" : "text-fortify-danger"}`}>
													{mlResult.prediction}
												</p>
											</div>
										</div>
								</div>
							</div>

								<div className="p-5 space-y-4">
									{/* Explanation */}
									<div className="glass-card p-4 !bg-fortify-bg/50">
										<p className="font-mono text-xs text-fortify-muted uppercase tracking-wider mb-2">
											Analysis
										</p>
										<p className="font-body text-sm text-fortify-text leading-relaxed">
											{mlResult.explanation}
										</p>
									</div>

									{/* Face + Hash */}
									<div className="grid grid-cols-2 gap-3">
										<div className="p-3 rounded-lg bg-fortify-bg/40 border border-fortify-border/40">
											<p className="font-mono text-[9px] text-fortify-muted uppercase mb-1">
												Face Detected
											</p>
											<div className="flex items-center gap-2">
												<div
													className={`w-2 h-2 rounded-full ${mlResult.face_detected ? "bg-fortify-success" : "bg-fortify-danger"}`}
												/>
												<span className="font-mono text-xs text-fortify-text">
													{mlResult.face_detected ? "Yes" : "No"}
												</span>
											</div>
										</div>
										<div className="p-3 rounded-lg bg-fortify-bg/40 border border-fortify-border/40">
											<p className="font-mono text-[9px] text-fortify-muted uppercase mb-1">
												SHA-256
											</p>
											<p
												className="font-mono text-[10px] text-fortify-accent truncate"
												title={mlResult.sha256_hash}>
												{mlResult.sha256_hash?.slice(0, 16)}...
											</p>
										</div>
									</div>

									{/* Metadata */}
									<div className="p-3 rounded-lg bg-fortify-bg/30 border border-fortify-border/30">
										<div className="flex justify-between items-center mb-2">
											<span className="font-mono text-xs text-fortify-text">
												Image Metadata
												<InfoTooltip
													text={FORENSIC_INFO.metadata}
												/>
											</span>
											<span
												className={`px-2 py-0.5 rounded text-[9px] font-mono font-semibold ${richMetadata ? "bg-fortify-success/10 text-fortify-success" : "bg-fortify-warning/10 text-fortify-warning"}`}>
												{richMetadata ? "PRESENT" : "MINIMAL"}
											</span>
										</div>
										{mlResult.metadata &&
											Object.entries(mlResult.metadata).map(
												([key, value]) => (
													<div
														key={key}
														className="flex justify-between items-start py-1 border-b border-fortify-border/20 last:border-0">
														<span className="font-mono text-[10px] text-fortify-muted capitalize">
															{key.replace(/_/g, " ")}
														</span>
														<span
															className="font-mono text-[10px] text-fortify-text/80 text-right max-w-[60%] truncate"
															title={String(value)}>
															{String(value)}
														</span>
													</div>
												),
											)}
									</div>

									{/* Forensic Modules */}
									<div>
										<p className="font-mono text-xs text-fortify-muted uppercase tracking-wider mb-3">
											Forensic Analysis Modules
										</p>
										<div className="space-y-2.5">
											{/* ELA */}
											<div className="p-3 rounded-lg bg-fortify-bg/30 border border-fortify-border/30">
												<div className="flex justify-between items-center mb-1.5">
													<span className="font-mono text-xs text-fortify-text">
														Error Level Analysis
														<InfoTooltip
															text={FORENSIC_INFO.ela}
														/>
													</span>
													<span
														className="font-mono text-xs font-semibold"
														style={{
															color: scoreColor(
																mlResult.ela_score,
																true,
															),
														}}>
														{mlResult.ela_score?.toFixed(1)}
													</span>
												</div>
												<div className="h-1 rounded-full bg-fortify-border overflow-hidden mb-1.5">
													<div
														className="h-full rounded-full transition-all duration-1000"
														style={{
															width: `${Math.min(mlResult.ela_score, 100)}%`,
															background: scoreColor(
																mlResult.ela_score,
																true,
															),
														}}
													/>
												</div>
												<p className="font-mono text-[10px] text-fortify-muted/60">
													{mlResult.ela_interpretation}
												</p>
												<ForensicImage
													src={mlResult.ela_image}
													alt="ELA Artifact"
												/>
											</div>

											{/* Sensor Noise */}
											<div className="p-3 rounded-lg bg-fortify-bg/30 border border-fortify-border/30">
												<div className="flex justify-between items-center mb-1.5">
													<span className="font-mono text-xs text-fortify-text">
														Sensor Noise
														<InfoTooltip
															text={FORENSIC_INFO.noise}
														/>
													</span>
													<span className="font-mono text-xs font-semibold text-fortify-accent">
														{mlResult.sensor_noise?.noise_score?.toFixed(
															2,
														)}
													</span>
												</div>
												<p className="font-mono text-[10px] text-fortify-muted/60 mb-2">
													{
														mlResult.sensor_noise
															?.noise_interpretation
													}
												</p>
												<div className="flex justify-between items-center mb-1">
													<span className="font-mono text-[10px] text-fortify-muted">
														PRNU Pattern
														<InfoTooltip
															text={FORENSIC_INFO.prnu}
														/>
													</span>
													<span className="font-mono text-[10px] font-semibold text-fortify-muted">
														{mlResult.sensor_noise?.prnu_score?.toFixed(
															4,
														)}
													</span>
												</div>
												<p className="font-mono text-[10px] text-fortify-muted/60">
													{
														mlResult.sensor_noise
															?.prnu_interpretation
													}
												</p>
												<ForensicImage
													src={mlResult.noise_image}
													alt="Noise Residual"
												/>
											</div>

											{/* Upsampling */}
											<div className="p-3 rounded-lg bg-fortify-bg/30 border border-fortify-border/30">
												<div className="flex justify-between items-center mb-1.5">
													<span className="font-mono text-xs text-fortify-text">
														GAN Upsampling
														<InfoTooltip
															text={FORENSIC_INFO.upsampling}
														/>
													</span>
													<span
														className="font-mono text-xs font-semibold"
														style={{
															color: scoreColor(
																mlResult.upsampling_analysis
																	?.upsampling_score,
																true,
															),
														}}>
														{mlResult.upsampling_analysis?.upsampling_score?.toFixed(
															1,
														)}
													</span>
												</div>
												<div className="h-1 rounded-full bg-fortify-border overflow-hidden mb-1.5">
													<div
														className="h-full rounded-full transition-all duration-1000"
														style={{
															width: `${Math.min(mlResult.upsampling_analysis?.upsampling_score ?? 0, 100)}%`,
															background: scoreColor(
																mlResult.upsampling_analysis
																	?.upsampling_score,
																true,
															),
														}}
													/>
												</div>
												<p className="font-mono text-[10px] text-fortify-muted/60">
													{
														mlResult.upsampling_analysis
															?.upsampling_interpretation
													}
												</p>
												<ForensicImage
													src={mlResult.upsampling_image}
													alt="Upsampling Artifact"
												/>
											</div>

											{/* Landmark */}
											<div className="p-3 rounded-lg bg-fortify-bg/30 border border-fortify-border/30">
												<div className="flex justify-between items-center mb-1.5">
													<span className="font-mono text-xs text-fortify-text">
														Facial Landmarks
														<InfoTooltip
															text={FORENSIC_INFO.landmark}
														/>
													</span>
													<span
														className="font-mono text-xs font-semibold"
														style={{
															color: scoreColor(
																mlResult.landmark_analysis
																	?.landmark_score,
																true,
															),
														}}>
														{mlResult.landmark_analysis?.landmark_score?.toFixed(
															1,
														)}
													</span>
												</div>
												<div className="h-1 rounded-full bg-fortify-border overflow-hidden mb-1.5">
													<div
														className="h-full rounded-full transition-all duration-1000"
														style={{
															width: `${Math.min(mlResult.landmark_analysis?.landmark_score ?? 0, 100)}%`,
															background: scoreColor(
																mlResult.landmark_analysis
																	?.landmark_score,
																true,
															),
														}}
													/>
												</div>
												<p className="font-mono text-[10px] text-fortify-muted/60">
													{
														mlResult.landmark_analysis
															?.landmark_interpretation
													}
												</p>
											</div>

											{/* Texture */}
											<div className="p-3 rounded-lg bg-fortify-bg/30 border border-fortify-border/30">
												<div className="flex justify-between items-center mb-1.5">
													<span className="font-mono text-xs text-fortify-text">
														Texture Analysis
														<InfoTooltip
															text={FORENSIC_INFO.texture}
														/>
													</span>
													<span
														className="font-mono text-xs font-semibold"
														style={{
															color: scoreColor(
																mlResult.texture_analysis
																	?.texture_score,
																true,
															),
														}}>
														{mlResult.texture_analysis?.texture_score?.toFixed(
															1,
														)}
													</span>
												</div>
												<div className="h-1 rounded-full bg-fortify-border overflow-hidden mb-1.5">
													<div
														className="h-full rounded-full transition-all duration-1000"
														style={{
															width: `${Math.min(mlResult.texture_analysis?.texture_score ?? 0, 100)}%`,
															background: scoreColor(
																mlResult.texture_analysis
																	?.texture_score,
																true,
															),
														}}
													/>
												</div>
												<p className="font-mono text-[10px] text-fortify-muted/60">
													{
														mlResult.texture_analysis
															?.texture_interpretation
													}
												</p>
											</div>

											{/* Client-side */}
											{forensicMetrics && (
												<>
													<div className="p-3 rounded-lg bg-fortify-bg/30 border border-fortify-border/30">
														<div className="flex justify-between items-center mb-1.5">
															<span className="font-mono text-xs text-fortify-text">
																Compression
																<InfoTooltip
																	text={
																		FORENSIC_INFO.compression
																	}
																/>
															</span>
															<span
																className="font-mono text-xs font-semibold"
																style={{
																	color: scoreColor(
																		forensicMetrics.compressionScore,
																	),
																}}>
																{
																	forensicMetrics.compressionScore
																}
																%
															</span>
														</div>
														<div className="h-1 rounded-full bg-fortify-border overflow-hidden">
															<div
																className="h-full rounded-full transition-all duration-1000"
																style={{
																	width: `${forensicMetrics.compressionScore}%`,
																	background: scoreColor(
																		forensicMetrics.compressionScore,
																	),
																}}
															/>
														</div>
													</div>
													<div className="p-3 rounded-lg bg-fortify-bg/30 border border-fortify-border/30">
														<div className="flex justify-between items-center mb-1.5">
															<span className="font-mono text-xs text-fortify-text">
																Edge Consistency
																<InfoTooltip
																	text={FORENSIC_INFO.edge}
																/>
															</span>
															<span
																className="font-mono text-xs font-semibold"
																style={{
																	color: scoreColor(
																		forensicMetrics.edgeScore,
																	),
																}}>
																{forensicMetrics.edgeScore}%
															</span>
														</div>
														<div className="h-1 rounded-full bg-fortify-border overflow-hidden">
															<div
																className="h-full rounded-full transition-all duration-1000"
																style={{
																	width: `${forensicMetrics.edgeScore}%`,
																	background: scoreColor(
																		forensicMetrics.edgeScore,
																	),
																}}
															/>
														</div>
													</div>
												</>
											)}
										</div>
									</div>

									{/* Disclaimer */}
									<div className="p-3 rounded-lg border border-fortify-border/40 bg-fortify-bg/40">
										<div className="flex items-start gap-2">
											<svg
												className="w-3.5 h-3.5 text-fortify-accent/40 mt-0.5 flex-shrink-0"
												viewBox="0 0 24 24"
												fill="none"
												stroke="currentColor"
												strokeWidth="1.5">
												<circle cx="12" cy="12" r="10" />
												<path d="M12 16v-4M12 8h.01" />
											</svg>
											<p className="font-mono text-[10px] text-fortify-muted/60 leading-relaxed">
												Verdict determined by custom EfficientNet-B3
												with SE attention, fused with 6 forensic
												modules: Error Level Analysis, sensor
												noise/PRNU, GAN upsampling detection, facial
												landmark consistency, and GLCM texture
												analysis. Detection reliability indicates
												overall certainty.
											</p>
										</div>
									</div>

									<button
										onClick={handleReset}
										className="btn-ghost w-full !py-2.5 flex items-center justify-center gap-2">
										<svg
											className="w-4 h-4"
											viewBox="0 0 24 24"
											fill="none"
											stroke="currentColor"
											strokeWidth="2">
											<path d="M1 4v6h6M23 20v-6h-6" />
											<path d="M20.49 9A9 9 0 005.64 5.64L1 10m22 4l-4.64 4.36A9 9 0 013.51 15" />
										</svg>
										Scan Another Image
									</button>
								</div>
							</div>
						)}
					</div>
				</div>

				{/* Artifact Gallery */}
				{bottomArtifacts.length > 0 && (
					<div className="mt-6 upload-fade">
						<div className="grid grid-cols-1 md:grid-cols-3 gap-4">
							{bottomArtifacts.map((artifact) => (
								<div
									key={artifact.title}
									className="glass-card p-4 !bg-fortify-bg/60 backdrop-blur-xl border border-fortify-accent/20">
									<div className="flex items-center justify-between mb-3 gap-3">
										<p className="font-mono text-xs text-fortify-muted uppercase tracking-wider">
											{artifact.title}
										</p>
										<span className="px-2 py-0.5 rounded text-[9px] font-mono bg-fortify-accent/10 text-fortify-accent border border-fortify-accent/20 whitespace-nowrap">
											{artifact.badge}
										</span>
									</div>
									<div className="aspect-square overflow-hidden rounded-xl border border-fortify-border bg-fortify-bg/40">
										<img
											src={artifact.src}
											alt={artifact.title}
											className="w-full h-full object-cover"
										/>
									</div>
									<p className="mt-3 font-mono text-[10px] text-fortify-muted/50 leading-relaxed">
										{artifact.description}
									</p>
								</div>
							))}
						</div>
					</div>
				)}
			</main>
		</div>
	);
}

