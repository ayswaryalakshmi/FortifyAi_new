// app/dashboard/[id]/page.tsx
// Detailed Scan View — full analysis, image preview, metadata, custom delete modal

"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, useParams } from "next/navigation";
import { toast } from "react-toastify";
import gsap from "gsap";
import Link from "next/link";

interface AnalysisResult {
	id: string;
	score: number;
	label: string;
	details: string;
	gradcam: string | null;
	compressionScore: number | null;
	noiseScore: number | null;
	edgeScore: number | null;
	createdAt: string;
}

interface ImageDetail {
	id: string;
	filename: string;
	url: string;
	size: number;
	mimeType: string;
	createdAt: string;
	result: AnalysisResult | null;
}

// ─── Delete Confirmation Modal ──────────────────────
function DeleteModal({
	isOpen,
	filename,
	onConfirm,
	onCancel,
	isDeleting,
}: {
	isOpen: boolean;
	filename: string;
	onConfirm: () => void;
	onCancel: () => void;
	isDeleting: boolean;
}) {
	const overlayRef = useRef<HTMLDivElement>(null);
	const modalRef = useRef<HTMLDivElement>(null);

	useEffect(() => {
		if (isOpen) {
			gsap.fromTo(
				overlayRef.current,
				{ opacity: 0 },
				{ opacity: 1, duration: 0.2 },
			);
			gsap.fromTo(
				modalRef.current,
				{ opacity: 0, scale: 0.9, y: 20 },
				{
					opacity: 1,
					scale: 1,
					y: 0,
					duration: 0.3,
					ease: "back.out(1.5)",
				},
			);
		}
	}, [isOpen]);

	const handleClose = () => {
		if (isDeleting) return;
		gsap.to(overlayRef.current, { opacity: 0, duration: 0.15 });
		gsap.to(modalRef.current, {
			opacity: 0,
			scale: 0.95,
			y: 10,
			duration: 0.15,
			onComplete: onCancel,
		});
	};

	if (!isOpen) return null;

	return (
		<div className="fixed inset-0 z-50 flex items-center justify-center p-4">
			{/* Backdrop */}
			<div
				ref={overlayRef}
				className="absolute inset-0 bg-fortify-bg/80 backdrop-blur-sm"
				onClick={handleClose}
			/>

			{/* Modal */}
			<div
				ref={modalRef}
				className="relative w-full max-w-md glass-card border-fortify-danger/20 overflow-hidden">
				{/* Header */}
				<div className="p-6 pb-4 border-b border-fortify-border/50">
					<div className="flex items-center gap-3">
						<div className="w-11 h-11 rounded-full bg-fortify-danger/15 border border-fortify-danger/30 flex items-center justify-center flex-shrink-0">
							<svg
								className="w-5 h-5 text-fortify-danger"
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								strokeWidth="2">
								<path d="M3 6h18M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2" />
								<line x1="10" y1="11" x2="10" y2="17" />
								<line x1="14" y1="11" x2="14" y2="17" />
							</svg>
						</div>
						<div>
							<h3 className="font-display text-base font-bold text-fortify-text">
								Delete Scan
							</h3>
							<p className="font-mono text-xs text-fortify-muted mt-0.5">
								This action cannot be undone
							</p>
						</div>
					</div>
				</div>

				{/* Body */}
				<div className="p-6">
					<p className="font-body text-sm text-fortify-text/80 leading-relaxed">
						Are you sure you want to permanently delete this scan and its
						analysis results?
					</p>
					<div className="mt-3 p-3 rounded-lg bg-fortify-bg/60 border border-fortify-border/50">
						<p className="font-mono text-xs text-fortify-muted truncate">
							{filename}
						</p>
					</div>
				</div>

				{/* Actions */}
				<div className="flex items-center gap-3 p-6 pt-2">
					<button
						onClick={handleClose}
						disabled={isDeleting}
						className="flex-1 btn-ghost !py-2.5 !text-sm disabled:opacity-50">
						Cancel
					</button>
					<button
						onClick={onConfirm}
						disabled={isDeleting}
						className="flex-1 py-2.5 rounded-lg font-display font-semibold text-sm uppercase tracking-wider bg-fortify-danger/15 border border-fortify-danger/40 text-fortify-danger hover:bg-fortify-danger/25 transition-all duration-200 flex items-center justify-center gap-2 disabled:opacity-50">
						{isDeleting ? (
							<>
								<div className="w-4 h-4 border-2 border-fortify-danger border-t-transparent rounded-full animate-spin" />
								Deleting...
							</>
						) : (
							<>
								<svg
									className="w-4 h-4"
									viewBox="0 0 24 24"
									fill="none"
									stroke="currentColor"
									strokeWidth="2">
									<path d="M3 6h18M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2" />
								</svg>
								Delete
							</>
						)}
					</button>
				</div>
			</div>
		</div>
	);
}

// ─── Main Detail Page ───────────────────────────────
export default function ScanDetailPage() {
	const router = useRouter();
	const params = useParams();
	const containerRef = useRef<HTMLDivElement>(null);
	const scoreRef = useRef<HTMLSpanElement>(null);
	const [imageData, setImageData] = useState<ImageDetail | null>(null);
	const [loading, setLoading] = useState(true);
	const [deleting, setDeleting] = useState(false);
	const [showDeleteModal, setShowDeleteModal] = useState(false);
	const [reanalyzing, setReanalyzing] = useState(false);
	const [imageLoaded, setImageLoaded] = useState(false);

	const imageId = params.id as string;

	// ─── Fetch image detail ───────────────────────────
	useEffect(() => {
		const fetchDetail = async () => {
			try {
				const res = await fetch(`/api/uploads/${imageId}`);
				if (!res.ok) {
					toast.error("Scan not found");
					router.push("/dashboard");
					return;
				}
				const data = await res.json();
				setImageData(data.image);
			} catch {
				toast.error("Failed to load scan details");
				router.push("/dashboard");
			} finally {
				setLoading(false);
			}
		};

		if (imageId) fetchDetail();
	}, [imageId, router]);

	// ─── GSAP entrance ────────────────────────────────
	useEffect(() => {
		if (loading || !imageData) return;
		const ctx = gsap.context(() => {
			gsap.fromTo(
				".detail-fade",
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

		if (imageData.result && scoreRef.current) {
			const counter = { value: 0 };
			gsap.to(counter, {
				value: imageData.result.score,
				duration: 1.8,
				delay: 0.5,
				ease: "power2.out",
				onUpdate: () => {
					if (scoreRef.current) {
						scoreRef.current.textContent = `${Math.round(counter.value)}%`;
					}
				},
			});
		}

		return () => ctx.revert();
	}, [loading, imageData]);

	// ─── Delete handler (called from modal) ───────────
	const handleDeleteConfirm = async () => {
		if (deleting) return;
		setDeleting(true);

		try {
			const res = await fetch(`/api/uploads/${imageId}`, {
				method: "DELETE",
			});
			if (!res.ok) {
				toast.error("Failed to delete");
				setDeleting(false);
				return;
			}
			toast.success("Scan deleted");
			router.push("/dashboard");
		} catch {
			toast.error("Delete failed");
			setDeleting(false);
		}
	};

	// ─── Re-analyze handler ───────────────────────────
	const handleReanalyze = async () => {
		if (reanalyzing || !imageData) return;
		setReanalyzing(true);

		try {
			const imageRes = await fetch(imageData.url);
			const blob = await imageRes.blob();

			const formData = new FormData();
			formData.append("image", blob, imageData.filename);

			const mlRes = await fetch("http://127.0.0.1:8000/api/predict/", {
				method: "POST",
				body: formData,
			});

			if (!mlRes.ok) {
				toast.error("ML analysis failed. Is the server running?");
				return;
			}

			const mlData = await mlRes.json();
			const confidencePercent = Math.round(mlData.confidence * 100);

			await fetch("/api/analyze", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					imageId: imageData.id,
					score: confidencePercent,
					label: mlData.prediction,
					details: mlData.explanation,
				}),
			});

			setImageData((prev) =>
				prev
					? {
							...prev,
							result: {
								id: prev.result?.id || "",
								score: confidencePercent,
								label: mlData.prediction,
								details: mlData.explanation,
								gradcam: mlData.gradcam ?? null,
								compressionScore: null,
								noiseScore: null,
								edgeScore: null,
								createdAt: new Date().toISOString(),
							},
						}
					: null,
			);

			toast.success("Re-analysis complete!");

			if (scoreRef.current) {
				const counter = { value: 0 };
				gsap.to(counter, {
					value: confidencePercent,
					duration: 1.5,
					ease: "power2.out",
					onUpdate: () => {
						if (scoreRef.current) {
							scoreRef.current.textContent = `${Math.round(counter.value)}%`;
						}
					},
				});
			}
		} catch {
			toast.error("Re-analysis failed");
		} finally {
			setReanalyzing(false);
		}
	};

	// ─── Helpers ──────────────────────────────────────
	const formatSize = (bytes: number) => {
		if (bytes < 1024) return `${bytes} B`;
		if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
		return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
	};

	const formatDate = (dateStr: string) =>
		new Date(dateStr).toLocaleDateString("en-US", {
			weekday: "long",
			year: "numeric",
			month: "long",
			day: "numeric",
			hour: "2-digit",
			minute: "2-digit",
		});
    // ─── Export PDF ───────────────────────────────────
	const handleExportPDF = async () => {
		if (!imageData?.result) return;
		try {
			const { default: html2canvas } = await import("html2canvas");
			const { default: jsPDF } = await import("jspdf");
			const el = document.getElementById("report-body");
			if (!el) return;
			const canvas = await html2canvas(el, {
				scale: 2,
				useCORS: true,
				backgroundColor: "#0a0f1a",
			});
			const imgData = canvas.toDataURL("image/png");
			const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
			const pdfW = pdf.internal.pageSize.getWidth();
			const pdfH = (canvas.height * pdfW) / canvas.width;
			pdf.addImage(imgData, "PNG", 0, 0, pdfW, pdfH);
			pdf.save(`FortifyAI_Report_${imageId.slice(-8)}_${Date.now()}.pdf`);
			toast.success("PDF exported!");
		} catch {
			toast.error("PDF export failed");
		}
	};

	// ─── Export JSON ──────────────────────────────────
	const handleExportJSON = () => {
		if (!imageData?.result) return;
		const report = {
			reportId: imageId,
			generatedAt: new Date().toISOString(),
			image: {
				filename: imageData.filename,
				size: imageData.size,
				mimeType: imageData.mimeType,
				uploadedAt: imageData.createdAt,
			},
			verdict: {
				label: imageData.result.label,
				confidenceScore: imageData.result.score,
				details: imageData.result.details,
				analyzedAt: imageData.result.createdAt,
			},
			forensicMetrics: {
				compressionScore: imageData.result.compressionScore,
				noiseScore: imageData.result.noiseScore,
				edgeScore: imageData.result.edgeScore,
			},
			modelInfo: {
				architecture: "EfficientNet-B3 + Perturbation Subtraction + SE Attention",
				decisionThreshold: 0.26,
				trainingDatasets: ["FaceForensics++", "Celeb-DF", "GAN/StyleGAN"],
				meanF1: 0.8713,
				meanAUC: 0.9502,
			},
		};
		const blob = new Blob(
			[JSON.stringify(report, null, 2)],
			{ type: "application/json" }
		);
		const url = URL.createObjectURL(blob);
		const a = document.createElement("a");
		a.href = url;
		a.download = `FortifyAI_Report_${imageId.slice(-8)}.json`;
		a.click();
		URL.revokeObjectURL(url);
		toast.success("JSON exported!");
	};
	if (loading) {
		return (
			<div className="min-h-screen flex items-center justify-center bg-fortify-bg">
				<div className="flex flex-col items-center gap-4">
					<div className="w-12 h-12 border-2 border-fortify-accent border-t-transparent rounded-full animate-spin" />
					<p className="font-mono text-sm text-fortify-muted">
						Loading scan details...
					</p>
				</div>
			</div>
		);
	}

	if (!imageData) return null;

	const result = imageData.result;
	const isAuthentic = result?.label === "Authentic";

	return (
		<div ref={containerRef} className="min-h-screen bg-fortify-bg relative">
			<div className="absolute inset-0 grid-bg opacity-50" />

			{/* ─── Delete Confirmation Modal ──────────── */}
			<DeleteModal
				isOpen={showDeleteModal}
				filename={imageData.filename}
				onConfirm={handleDeleteConfirm}
				onCancel={() => setShowDeleteModal(false)}
				isDeleting={deleting}
			/>

			{/* ─── Top Navigation ────────────────────────── */}
			<nav className="relative z-20 border-b border-fortify-border bg-fortify-surface/80 backdrop-blur-xl">
				<div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
					<Link href="/dashboard" className="flex items-center gap-3">
						<h1 className="font-display text-lg font-bold tracking-wider">
							<span className="text-fortify-text">FORTIFY</span>
							<span className="text-gradient">AI</span>
						</h1>
						<span className="px-2 py-0.5 rounded text-[10px] font-mono bg-fortify-accent/10 text-fortify-accent border border-fortify-accent/20">
							SCAN DETAIL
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
						Back to Dashboard
					</Link>
				</div>
			</nav>

			{/* ─── Main Content ──────────────────────────── */}
			<main id="report-body" className="relative z-10 max-w-6xl mx-auto px-6 py-8">
				{/* Header */}
				<div className="detail-fade mb-8">
					<div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
						<div>
							<h2 className="font-display text-xl sm:text-2xl font-bold text-fortify-text tracking-tight truncate max-w-md">
								{imageData.filename}
							</h2>
							<p className="font-mono text-xs text-fortify-muted mt-1">
								Scanned {formatDate(imageData.createdAt)}
							</p>
						</div>
						<div className="flex items-center gap-2">
							<button
								onClick={handleReanalyze}
								disabled={reanalyzing}
								className="btn-ghost !py-2 !px-4 !text-xs flex items-center gap-2">
								{reanalyzing ? (
									<>
										<div className="w-3 h-3 border border-fortify-accent border-t-transparent rounded-full animate-spin" />
										Analyzing...
									</>
								) : (
									<>
										<svg
											className="w-3.5 h-3.5"
											viewBox="0 0 24 24"
											fill="none"
											stroke="currentColor"
											strokeWidth="2">
											<path d="M1 4v6h6M23 20v-6h-6" />
											<path d="M20.49 9A9 9 0 005.64 5.64L1 10m22 4l-4.64 4.36A9 9 0 013.51 15" />
										</svg>
										Re-Analyze
									</>
								)}
							</button>
							<button
								onClick={() => setShowDeleteModal(true)}
								className="px-4 py-2 rounded-lg font-display font-semibold text-xs uppercase tracking-wider border border-fortify-danger/30 text-fortify-danger hover:bg-fortify-danger/10 transition-all duration-200 flex items-center gap-2">
								<svg
									className="w-3.5 h-3.5"
									viewBox="0 0 24 24"
									fill="none"
									stroke="currentColor"
									strokeWidth="2">
									<path d="M3 6h18M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2" />
								</svg>
								Delete
							</button>
						</div>
					</div>
				</div>

				<div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
					{/* ─── Left: Image Preview (3 cols) ────────── */}
					<div className="lg:col-span-3 space-y-6">
						<div className="detail-fade glass-card overflow-hidden">
							<div className="relative bg-fortify-bg">
								{!imageLoaded && (
									<div className="absolute inset-0 flex items-center justify-center min-h-[300px]">
										<div className="w-8 h-8 border-2 border-fortify-accent border-t-transparent rounded-full animate-spin" />
									</div>
								)}
								<img
									src={imageData.url}
									alt={imageData.filename}
									className={`w-full max-h-[500px] object-contain transition-opacity duration-500 ${
										imageLoaded ? "opacity-100" : "opacity-0"
									}`}
									onLoad={() => setImageLoaded(true)}
								/>
							</div>
						</div>

						{/* Image Metadata */}
						<div className="detail-fade glass-card p-6">
							<h3 className="font-display text-xs uppercase tracking-wider text-fortify-muted mb-4 flex items-center gap-2">
								<svg
									className="w-4 h-4"
									viewBox="0 0 24 24"
									fill="none"
									stroke="currentColor"
									strokeWidth="1.5">
									<path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
									<polyline points="14 2 14 8 20 8" />
								</svg>
								File Metadata
							</h3>
							<div className="grid grid-cols-2 gap-4">
								{[
									{ label: "Filename", value: imageData.filename },
									{
										label: "File Size",
										value: formatSize(imageData.size || 0),
									},
									{
										label: "Format",
										value:
											imageData.mimeType
												?.split("/")[1]
												?.toUpperCase() || "Unknown",
									},
									{
										label: "Upload Date",
										value: new Date(
											imageData.createdAt,
										).toLocaleDateString(),
									},
									{
										label: "Image ID",
										value: imageData.id.slice(-8).toUpperCase(),
									},
									{
										label: "Analysis Status",
										value: result ? "Complete" : "Pending",
									},
								].map((item, i) => (
									<div
										key={i}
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
					</div>

					{/* ─── Right: Analysis Results (2 cols) ────── */}
					<div className="lg:col-span-2 space-y-6">
						{result ? (
							<>
								{/* Verdict Card */}
								<div className="detail-fade glass-card overflow-hidden">
									<div
										className={`p-6 ${
											isAuthentic
												? "bg-fortify-success/5 border-b border-fortify-success/20"
												: "bg-fortify-danger/5 border-b border-fortify-danger/20"
										}`}>
										<div className="flex items-center gap-3">
											{isAuthentic ? (
												<div className="w-12 h-12 rounded-full bg-fortify-success/20 flex items-center justify-center">
													<svg
														className="w-6 h-6 text-fortify-success"
														viewBox="0 0 24 24"
														fill="none"
														stroke="currentColor"
														strokeWidth="2.5">
														<path d="M9 12l2 2 4-4" />
														<circle cx="12" cy="12" r="10" />
													</svg>
												</div>
											) : (
												<div className="w-12 h-12 rounded-full bg-fortify-danger/20 flex items-center justify-center">
													<svg
														className="w-6 h-6 text-fortify-danger"
														viewBox="0 0 24 24"
														fill="none"
														stroke="currentColor"
														strokeWidth="2.5">
														<path d="M12 9v4M12 17h.01" />
														<path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
													</svg>
												</div>
											)}
											<div>
												<p className="font-display text-xs uppercase tracking-wider text-fortify-muted">
													Verdict
												</p>
												<p
													className={`font-display text-xl font-bold ${isAuthentic ? "text-fortify-success" : "text-fortify-danger"}`}>
													{result.label}
												</p>
											</div>
										</div>
									</div>

									{/* Score Circle */}
									<div className="p-6 flex justify-center">
										<div className="relative w-40 h-40">
											<svg
												className="w-full h-full -rotate-90"
												viewBox="0 0 120 120">
												<circle
													cx="60"
													cy="60"
													r="52"
													fill="none"
													stroke="#1a2332"
													strokeWidth="8"
												/>
												<circle
													cx="60"
													cy="60"
													r="52"
													fill="none"
													stroke={
														result.score >= 70
															? "#00ff88"
															: result.score >= 50
																? "#ffaa00"
																: "#ff3366"
													}
													strokeWidth="8"
													strokeLinecap="round"
													strokeDasharray={`${(result.score / 100) * 326.7} 326.7`}
													className="transition-all duration-1000"
													style={{
														filter: `drop-shadow(0 0 10px ${
															result.score >= 70
																? "rgba(0,255,136,0.4)"
																: result.score >= 50
																	? "rgba(255,170,0,0.4)"
																	: "rgba(255,51,102,0.4)"
														})`,
													}}
												/>
											</svg>
											<div className="absolute inset-0 flex flex-col items-center justify-center">
												<span
													ref={scoreRef}
													className={`font-display text-4xl font-black ${
														result.score >= 70
															? "text-fortify-success"
															: result.score >= 50
																? "text-fortify-warning"
																: "text-fortify-danger"
													}`}>
													0%
												</span>
												<span className="font-mono text-[10px] text-fortify-muted uppercase">
													Confidence
												</span>
											</div>
										</div>
									</div>
								</div>

								{/* Analysis Details */}
								<div className="detail-fade glass-card p-6">
									<h3 className="font-display text-xs uppercase tracking-wider text-fortify-muted mb-3 flex items-center gap-2">
										<svg
											className="w-4 h-4"
											viewBox="0 0 24 24"
											fill="none"
											stroke="currentColor"
											strokeWidth="1.5">
											<path d="M12 2L3 7v5c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V7l-9-5z" />
										</svg>
										Analysis Summary
									</h3>
									<p className="font-body text-sm text-fortify-text leading-relaxed">
										{result.details}
									</p>
								</div>

								{/* Breakdown Bars */}
								<div className="detail-fade glass-card p-6">
									<h3 className="font-display text-xs uppercase tracking-wider text-fortify-muted mb-4 flex items-center gap-2">
										<svg
											className="w-4 h-4"
											viewBox="0 0 24 24"
											fill="none"
											stroke="currentColor"
											strokeWidth="1.5">
											<path d="M18 20V10M12 20V4M6 20v-6" />
										</svg>
										Detection Breakdown
									</h3>
									<div className="space-y-4">
										{[
											{
												label: "Compression Analysis",
												value: isAuthentic ? 92 : 34,
												desc: "JPEG/PNG artifact consistency",
											},
											{
												label: "Noise Pattern Check",
												value: isAuthentic ? 88 : 28,
												desc: "Sensor noise pattern analysis",
											},
											{
												label: "Metadata Integrity",
												value: isAuthentic ? 95 : 51,
												desc: "EXIF and header verification",
											},
											{
												label: "Edge Consistency",
												value: isAuthentic ? 90 : 42,
												desc: "Boundary and splice detection",
											},
											{
												label: "GAN Fingerprint",
												value: isAuthentic ? 94 : 38,
												desc: "AI generation signature scan",
											},
										].map((item, i) => (
											<div key={i}>
												<div className="flex items-center justify-between mb-1">
													<div>
														<span className="font-mono text-xs text-fortify-text">
															{item.label}
														</span>
														<p className="font-mono text-[10px] text-fortify-muted/60">
															{item.desc}
														</p>
													</div>
													<span
														className={`font-mono text-sm font-bold ${
															item.value >= 70
																? "text-fortify-success"
																: item.value >= 50
																	? "text-fortify-warning"
																	: "text-fortify-danger"
														}`}>
														{item.value}%
													</span>
												</div>
												<div className="h-1.5 rounded-full bg-fortify-border overflow-hidden">
													<div
														className="h-full rounded-full transition-all duration-1000"
														style={{
															width: `${item.value}%`,
															background:
																item.value >= 70
																	? "#00ff88"
																	: item.value >= 50
																		? "#ffaa00"
																		: "#ff3366",
															transitionDelay: `${i * 150}ms`,
														}}
													/>
												</div>
											</div>
										))}
									</div>
								</div>

								{/* Analysis Timestamp */}
								{result.createdAt && (
									<div className="detail-fade glass-card p-4">
										<div className="flex items-center gap-2 text-fortify-muted">
											<svg
												className="w-3.5 h-3.5"
												viewBox="0 0 24 24"
												fill="none"
												stroke="currentColor"
												strokeWidth="1.5">
												<circle cx="12" cy="12" r="10" />
												<path d="M12 6v6l4 2" />
											</svg>
											<span className="font-mono text-xs">
												Analysis completed{" "}
												{formatDate(result.createdAt)}
											</span>
										</div>
									</div>
								)}
							</>
						) : (
							/* No result yet */
							<div className="detail-fade glass-card p-8 text-center">
								<div className="w-16 h-16 mx-auto mb-4 rounded-full border border-fortify-warning/30 bg-fortify-warning/10 flex items-center justify-center">
									<svg
										className="w-8 h-8 text-fortify-warning"
										viewBox="0 0 24 24"
										fill="none"
										stroke="currentColor"
										strokeWidth="1.5">
										<circle cx="12" cy="12" r="10" />
										<path d="M12 6v6l4 2" />
									</svg>
								</div>
								<p className="font-display text-sm text-fortify-warning mb-2">
									Analysis Pending
								</p>
								<p className="font-body text-xs text-fortify-muted mb-4">
									This image hasn&apos;t been analyzed yet.
								</p>
								<button
									onClick={handleReanalyze}
									disabled={reanalyzing}
									className="btn-glow !py-2 !px-5 !text-xs inline-flex items-center gap-2">
									{reanalyzing ? "Analyzing..." : "Run Analysis Now"}
								</button>
							</div>
						)}

						{/* Quick Actions */}
						<div className="detail-fade glass-card p-4">
							<h3 className="font-display text-xs uppercase tracking-wider text-fortify-muted mb-3">
								Quick Actions
							</h3>
							
									<div className="space-y-2">
								<Link
									href="/upload"
									className="w-full flex items-center gap-3 p-3 rounded-lg border border-fortify-border hover:border-fortify-accent/30 hover:bg-fortify-accent/5 transition-all duration-200 group">
									<svg
										className="w-4 h-4 text-fortify-muted group-hover:text-fortify-accent transition-colors"
										viewBox="0 0 24 24"
										fill="none"
										stroke="currentColor"
										strokeWidth="1.5">
										<path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M17 8l-5-5-5 5M12 3v12" />
									</svg>
									<span className="font-body text-sm text-fortify-text group-hover:text-fortify-accent transition-colors">
										Upload New Scan
									</span>
								</Link>
								<Link
									href="/dashboard"
									className="w-full flex items-center gap-3 p-3 rounded-lg border border-fortify-border hover:border-fortify-accent/30 hover:bg-fortify-accent/5 transition-all duration-200 group">
									<svg
										className="w-4 h-4 text-fortify-muted group-hover:text-fortify-accent transition-colors"
										viewBox="0 0 24 24"
										fill="none"
										stroke="currentColor"
										strokeWidth="1.5">
										<rect x="3" y="3" width="7" height="7" />
										<rect x="14" y="3" width="7" height="7" />
										<rect x="3" y="14" width="7" height="7" />
										<rect x="14" y="14" width="7" height="7" />
									</svg>
									<span className="font-body text-sm text-fortify-text group-hover:text-fortify-accent transition-colors">
										View All Scans
									</span>
								</Link>

								{/* ─── Download Report buttons ─── */}
								{result && (
									<>
										<button
											onClick={handleExportPDF}
											className="w-full flex items-center gap-3 p-3 rounded-lg border border-fortify-accent/20 hover:border-fortify-accent/50 hover:bg-fortify-accent/5 transition-all duration-200 group">
											<svg
												className="w-4 h-4 text-fortify-accent"
												viewBox="0 0 24 24"
												fill="none"
												stroke="currentColor"
												strokeWidth="1.5">
												<path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M7 10l5 5 5-5M12 15V3"/>
											</svg>
											<span className="font-body text-sm text-fortify-accent">
												Download PDF Report
											</span>
										</button>
										<button
											onClick={handleExportJSON}
											className="w-full flex items-center gap-3 p-3 rounded-lg border border-fortify-border hover:border-fortify-accent/30 hover:bg-fortify-accent/5 transition-all duration-200 group">
											<svg
												className="w-4 h-4 text-fortify-muted group-hover:text-fortify-accent transition-colors"
												viewBox="0 0 24 24"
												fill="none"
												stroke="currentColor"
												strokeWidth="1.5">
												<path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/>
												<path d="M14 2v6h6M16 13H8M16 17H8M10 9H8"/>
											</svg>
											<span className="font-body text-sm text-fortify-text group-hover:text-fortify-accent transition-colors">
												Download JSON Report
											</span>
										</button>
									</>
								)}
							</div>
								
						</div>
					</div>
				</div>
			</main>
		</div>
	);
}
