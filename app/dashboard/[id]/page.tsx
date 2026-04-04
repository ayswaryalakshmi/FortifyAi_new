"use client";

import { useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import gsap from "gsap";
import { toast } from "react-toastify";
import { analyzeImageClient, type ForensicMetrics } from "@/lib/imageAnalysis";
import {
	type MLResponse,
	hasRichMetadata,
	isAuthenticPrediction,
	normalizeImageSource,
	toStoredScore,
} from "@/lib/mlResponse";

interface AnalysisResult {
	id: string;
	score: number;
	label: string;
	details: string;
	gradcam: string | null;
	mlResponse: MLResponse | null;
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

const FORENSIC_INFO: Record<string, string> = {
	ela: "Error Level Analysis - re-compresses the image and measures pixel differences. Manipulated regions show inconsistent compression levels.",
	noise: "Measures high-frequency sensor noise using Laplacian variance. Real photos have natural noise patterns. AI images tend to be unnaturally smooth.",
	prnu: "Photo Response Non-Uniformity - detects the unique sensor fingerprint from the camera. Synthetic images lack this fingerprint.",
	upsampling:
		"Detects GAN upsampling artifacts - periodic patterns left by neural network upscaling layers used in face generation.",
	landmark:
		"Analyzes facial landmark geometry consistency. Deepfakes often have subtle misalignments in eye, nose, and mouth positioning.",
	texture:
		"GLCM texture analysis - examines micro-texture patterns. Synthetic faces often have unnaturally uniform or repetitive textures.",
	compression:
		"Detects JPEG 8x8 block boundary artifacts. Edited images show double-compression or misaligned grids.",
	edge: "Analyzes edge energy distribution using Sobel operators. Spliced images show sudden density shifts between regions.",
	metadata:
		"EXIF and structural metadata extracted from the image. Authentic photos contain rich metadata; AI-generated or edited images often have missing or stripped fields.",
};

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
				className="ml-1.5 w-3.5 h-3.5 rounded-full border border-fortify-muted/30 text-fortify-muted/50 hover:text-fortify-accent hover:border-fortify-accent/40 transition-colors inline-flex items-center justify-center text-[9px] font-mono leading-none">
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
		if (!isOpen) return;
		gsap.fromTo(
			overlayRef.current,
			{ opacity: 0 },
			{ opacity: 1, duration: 0.2 },
		);
		gsap.fromTo(
			modalRef.current,
			{ opacity: 0, scale: 0.9, y: 20 },
			{ opacity: 1, scale: 1, y: 0, duration: 0.3, ease: "back.out(1.5)" },
		);
	}, [isOpen]);

	if (!isOpen) return null;

	const close = () => {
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

	return (
		<div className="fixed inset-0 z-50 flex items-center justify-center p-4">
			<div
				ref={overlayRef}
				className="absolute inset-0 bg-fortify-bg/80 backdrop-blur-sm"
				onClick={close}
			/>
			<div
				ref={modalRef}
				className="relative w-full max-w-md glass-card border-fortify-danger/20 overflow-hidden">
				<div className="p-6 border-b border-fortify-border/50">
					<h3 className="font-display text-base font-bold text-fortify-text">
						Delete Scan
					</h3>
					<p className="font-mono text-xs text-fortify-muted mt-1">
						This action cannot be undone
					</p>
				</div>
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
				<div className="flex items-center gap-3 p-6 pt-0">
					<button
						onClick={close}
						disabled={isDeleting}
						className="flex-1 btn-ghost !py-2.5 !text-sm disabled:opacity-50">
						Cancel
					</button>
					<button
						onClick={onConfirm}
						disabled={isDeleting}
						className="flex-1 py-2.5 rounded-lg font-display font-semibold text-sm uppercase tracking-wider bg-fortify-danger/15 border border-fortify-danger/40 text-fortify-danger hover:bg-fortify-danger/25 transition-all duration-200 disabled:opacity-50">
						{isDeleting ? "Deleting..." : "Delete"}
					</button>
				</div>
			</div>
		</div>
	);
}

function ProgressRow({
	title,
	tooltip,
	score,
	interpretation,
	color,
}: {
	title: string;
	tooltip: string;
	score?: number;
	interpretation?: string;
	color: string;
}) {
	return (
		<div className="p-3 rounded-lg bg-fortify-bg/30 border border-fortify-border/30">
			<div className="flex justify-between items-center mb-1.5">
				<span className="font-mono text-xs text-fortify-text">
					{title}
					<InfoTooltip text={tooltip} />
				</span>
				<span className="font-mono text-xs font-semibold" style={{ color }}>
					{typeof score === "number" ? score.toFixed(1) : "--"}
				</span>
			</div>
			<div className="h-1 rounded-full bg-fortify-border overflow-hidden mb-1.5">
				<div
					className="h-full rounded-full transition-all duration-1000"
					style={{
						width: `${Math.min(score ?? 0, 100)}%`,
						background: color,
					}}
				/>
			</div>
			<p className="font-mono text-[10px] text-fortify-muted/60">
				{interpretation || "Not available"}
			</p>
		</div>
	);
}

function formatMetricValue(value?: number | null, digits = 1) {
	if (typeof value !== "number" || Number.isNaN(value)) return "--";
	return value.toFixed(digits);
}

function humanizeKey(key: string) {
	return key.replace(/_/g, " ").replace(/\b\w/g, (char) => char.toUpperCase());
}

interface ReportMetricItem {
	label: string;
	value: string;
	interpretation?: string;
}

interface ReportMetricGroup {
	title: string;
	items: ReportMetricItem[];
}

export default function ScanDetailPage() {
	const router = useRouter();
	const params = useParams();
	const containerRef = useRef<HTMLDivElement>(null);
	const resultRef = useRef<HTMLDivElement>(null);
	const pdfReportRef = useRef<HTMLDivElement>(null);
	const imageId = params.id as string;

	const [imageData, setImageData] = useState<ImageDetail | null>(null);
	const [loading, setLoading] = useState(true);
	const [deleting, setDeleting] = useState(false);
	const [showDeleteModal, setShowDeleteModal] = useState(false);
	const [reanalyzing, setReanalyzing] = useState(false);
	const [imageLoaded, setImageLoaded] = useState(false);
	const [forensicMetrics, setForensicMetrics] =
		useState<ForensicMetrics | null>(null);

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

	useEffect(() => {
		if (loading || !imageData) return;
		const ctx = gsap.context(() => {
			gsap.fromTo(
				".detail-fade",
				{ y: 30, opacity: 0 },
				{
					y: 0,
					opacity: 1,
					stagger: 0.08,
					duration: 0.6,
					ease: "power3.out",
				},
			);
		}, containerRef);
		if (imageData.result?.mlResponse && resultRef.current) {
			gsap.fromTo(
				resultRef.current,
				{ y: 40, opacity: 0, scale: 0.95 },
				{ y: 0, opacity: 1, scale: 1, duration: 0.8, ease: "power3.out" },
			);
		}
		return () => ctx.revert();
	}, [imageData, loading]);

	useEffect(() => {
		if (!imageData) return;
		let cancelled = false;
		const loadMetrics = async () => {
			try {
				const imageRes = await fetch(imageData.url);
				const blob = await imageRes.blob();
				const file = new File([blob], imageData.filename, {
					type: imageData.mimeType || blob.type || "image/png",
				});
				const metrics = await analyzeImageClient(file);
				if (!cancelled) setForensicMetrics(metrics);
			} catch {
				if (!cancelled) setForensicMetrics(null);
			}
		};
		loadMetrics();
		return () => {
			cancelled = true;
		};
	}, [imageData]);

	const scoreColor = (score = 0, invert = false) => {
		const value = invert ? 100 - score : score;
		if (value >= 70) return "#00ff88";
		if (value >= 40) return "#ffaa00";
		return "#ff3366";
	};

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

	const handleReanalyze = async () => {
		if (reanalyzing || !imageData) return;
		setReanalyzing(true);
		try {
			const imageRes = await fetch(imageData.url);
			const blob = await imageRes.blob();
			const file = new File([blob], imageData.filename, {
				type: imageData.mimeType || blob.type || "image/png",
			});
			const clientMetrics = await analyzeImageClient(file);
			setForensicMetrics(clientMetrics);

			const formData = new FormData();
			formData.append("image", file, imageData.filename);
			const mlRes = await fetch("http://127.0.0.1:8000/api/predict/", {
				method: "POST",
				body: formData,
			});
			if (!mlRes.ok) {
				toast.error("ML analysis failed. Is the server running?");
				return;
			}

			const mlData: MLResponse = await mlRes.json();
			const storedScore = toStoredScore(mlData.confidence);
			const saveRes = await fetch("/api/analyze", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					imageId: imageData.id,
					score: storedScore,
					label: mlData.prediction,
					details: mlData.explanation,
					gradcam: mlData.gradcam ?? null,
					compressionScore: clientMetrics.compressionScore,
					noiseScore: clientMetrics.noiseScore,
					edgeScore: clientMetrics.edgeScore,
					mlResponse: mlData,
				}),
			});
			if (!saveRes.ok) {
				toast.error("Failed to save updated analysis");
				return;
			}

			setImageData((prev) =>
				prev
					? {
							...prev,
							result: {
								id: prev.result?.id || "",
								score: storedScore,
								label: mlData.prediction,
								details: mlData.explanation,
								gradcam: mlData.gradcam ?? null,
								mlResponse: mlData,
								compressionScore: clientMetrics.compressionScore,
								noiseScore: clientMetrics.noiseScore,
								edgeScore: clientMetrics.edgeScore,
								createdAt: new Date().toISOString(),
							},
						}
					: null,
			);
			toast.success("Re-analysis complete!");
		} catch {
			toast.error("Re-analysis failed");
		} finally {
			setReanalyzing(false);
		}
	};

	const handleExportPDF = async () => {
		if (!imageData?.result) return;
		try {
			const el = pdfReportRef.current;
			if (!el) {
				throw new Error("PDF content missing");
			}
			const { default: html2canvas } = await import("html2canvas");
			const { default: jsPDF } = await import("jspdf");
			const pdf = new jsPDF({
				orientation: "portrait",
				unit: "mm",
				format: "a4",
			});
			const pageWidth = pdf.internal.pageSize.getWidth() - 12;
			const pageHeight = pdf.internal.pageSize.getHeight() - 12;
			const reportPages = Array.from(
				el.querySelectorAll<HTMLElement>("[data-pdf-page]"),
			);
			if (reportPages.length === 0) {
				throw new Error("PDF pages missing");
			}

			for (let index = 0; index < reportPages.length; index++) {
				const pageEl = reportPages[index];
				const canvas = await html2canvas(pageEl, {
					scale: 2,
					useCORS: true,
					backgroundColor: "#f4efe6",
				});
				const imgData = canvas.toDataURL("image/jpeg", 0.95);
				const widthRatio = pageWidth / canvas.width;
				const heightRatio = pageHeight / canvas.height;
				const scale = Math.min(widthRatio, heightRatio);
				const imgWidth = canvas.width * scale;
				const imgHeight = canvas.height * scale;
				const x = (pdf.internal.pageSize.getWidth() - imgWidth) / 2;
				const y = (pdf.internal.pageSize.getHeight() - imgHeight) / 2;

				if (index > 0) {
					pdf.addPage();
				}
				pdf.addImage(imgData, "JPEG", x, y, imgWidth, imgHeight);
			}

			pdf.save(`FortifyAI_Report_${imageId.slice(-8)}_${Date.now()}.pdf`);
			toast.success("PDF exported!");
		} catch (err) {
			console.error("PDF export failed", err);
			toast.error("PDF export failed. Please try again.");
		}
	};

	const handleExportJSON = () => {
		if (!imageData?.result) return;
		const { score: _score, mlResponse, ...verdictWithoutScore } = imageData.result;
		const fullModelResponse = mlResponse
			? (({ confidence: _confidence, ...rest }) => rest)(mlResponse)
			: null;
		const report = {
			reportId: imageId,
			generatedAt: new Date().toISOString(),
			image: {
				id: imageData.id,
				url: imageData.url,
				filename: imageData.filename,
				size: imageData.size,
				mimeType: imageData.mimeType,
				uploadedAt: imageData.createdAt,
			},
			verdict: verdictWithoutScore,
			forensicMetrics: reportMetricGroups,
			artifacts: bottomArtifacts,
			fullModelResponse,
		};
		const blob = new Blob([JSON.stringify(report, null, 2)], {
			type: "application/json",
		});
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
	const mlResult = result?.mlResponse ?? null;
	const richMetadata = hasRichMetadata(mlResult?.metadata);
	const isAuthentic = isAuthenticPrediction(
		mlResult?.prediction ?? result?.label,
	);
	const fileMeta = [
		{ label: "Filename", value: imageData.filename },
		{ label: "File Size", value: formatSize(imageData.size || 0) },
		{
			label: "Format",
			value: imageData.mimeType?.split("/")[1]?.toUpperCase() || "Unknown",
		},
		{
			label: "Upload Date",
			value: new Date(imageData.createdAt).toLocaleDateString(),
		},
		{ label: "Image ID", value: imageData.id.slice(-8).toUpperCase() },
		{ label: "Analysis Status", value: result ? "Complete" : "Pending" },
	];
	const bottomArtifacts = mlResult
		? [
				{
					title: "Grad-CAM Attention",
					badge: "EfficientNet-B3",
					src: normalizeImageSource(mlResult.gradcam),
					description:
						"Neural attention heatmap showing the regions most responsible for the model's decision.",
				},
				{
					title: "ELA Artifact",
					badge: "Error Level Analysis",
					src: normalizeImageSource(mlResult.ela_image),
					description:
						"Compression-difference map used to reveal edited or synthetically reconstructed regions.",
				},
				{
					title: mlResult.upsampling_image
						? "GAN Upsampling Artifact"
						: "Sensor Noise Artifact",
					badge: mlResult.upsampling_image ? "GAN Trace" : "Noise Trace",
					src: normalizeImageSource(
						mlResult.upsampling_image ?? mlResult.noise_image,
					),
					description: mlResult.upsampling_image
						? "Periodic upsampling traces commonly associated with GAN image generation."
						: "Residual sensor-noise view highlighting irregular synthetic patterns.",
				},
			].filter(
				(
					artifact,
				): artifact is {
					title: string;
					badge: string;
					src: string;
					description: string;
				} => Boolean(artifact.src),
			)
		: result?.gradcam
			? [
					{
						title: "Grad-CAM Attention",
						badge: "Legacy Result",
						src: normalizeImageSource(result.gradcam)!,
						description:
							"This older saved scan only has Grad-CAM persisted. Re-analyze to load the full forensic report.",
					},
				]
			: [];
	const reportMetricGroups: ReportMetricGroup[] = [
		{
			title: "Core Signals",
			items: [
				{
					label: "Prediction",
					value: mlResult?.prediction || result?.label || "Unknown",
				},
				{
					label: "Detection Reliability",
					value: mlResult?.detection_reliability || "Not available",
				},
				{
					label: "Face Detected",
					value: mlResult ? (mlResult.face_detected ? "Yes" : "No") : "Unknown",
				},
				{
					label: "SHA-256",
					value: mlResult?.sha256_hash || "Not available",
				},
			],
		},
		{
			title: "Forensic Modules",
			items: [
				{
					label: "Error Level Analysis",
					value: formatMetricValue(mlResult?.ela_score),
					interpretation: mlResult?.ela_interpretation || "Not available",
				},
				{
					label: "Sensor Noise",
					value: formatMetricValue(mlResult?.sensor_noise?.noise_score, 2),
					interpretation:
						mlResult?.sensor_noise?.noise_interpretation || "Not available",
				},
				{
					label: "PRNU Pattern",
					value: formatMetricValue(mlResult?.sensor_noise?.prnu_score, 4),
					interpretation:
						mlResult?.sensor_noise?.prnu_interpretation || "Not available",
				},
				{
					label: "GAN Upsampling",
					value: formatMetricValue(
						mlResult?.upsampling_analysis?.upsampling_score,
					),
					interpretation:
						mlResult?.upsampling_analysis?.upsampling_interpretation ||
						"Not available",
				},
				{
					label: "Facial Landmarks",
					value: formatMetricValue(
						mlResult?.landmark_analysis?.landmark_score,
					),
					interpretation:
						mlResult?.landmark_analysis?.landmark_interpretation ||
						"Not available",
				},
				{
					label: "Texture Analysis",
					value: formatMetricValue(mlResult?.texture_analysis?.texture_score),
					interpretation:
						mlResult?.texture_analysis?.texture_interpretation ||
						"Not available",
				},
				{
					label: "Compression",
					value: formatMetricValue(forensicMetrics?.compressionScore),
					interpretation:
						typeof forensicMetrics?.compressionScore === "number"
							? `${forensicMetrics.compressionScore}%`
							: "Not available",
				},
				{
					label: "Edge Consistency",
					value: formatMetricValue(forensicMetrics?.edgeScore),
					interpretation:
						typeof forensicMetrics?.edgeScore === "number"
							? `${forensicMetrics.edgeScore}%`
							: "Not available",
				},
			],
		},
	];
	const coreSignalsGroup = reportMetricGroups[0];
	const forensicModulesGroup = reportMetricGroups[1];
	const metadataEntries = mlResult?.metadata ? Object.entries(mlResult.metadata) : [];
	const pdfCoreHighlights = [
		{
			title: "Report ID",
			value: imageData.id.slice(-8).toUpperCase(),
		},
		{
			title: "Scanned On",
			value: formatDate(imageData.createdAt),
		},
		{
			title: "Artifacts Available",
			value: bottomArtifacts.length
				? `${bottomArtifacts.length} visual panels included`
				: "No artifact panels available",
		},
		{
			title: "Analysis Status",
			value: result ? "Complete forensic payload attached" : "Pending analysis",
		},
	];
	const pdfForensicGuide = [
		{
			title: "Error Level Analysis",
			description: FORENSIC_INFO.ela,
		},
		{
			title: "Sensor Noise + PRNU",
			description: `${FORENSIC_INFO.noise} ${FORENSIC_INFO.prnu}`,
		},
		{
			title: "GAN + Landmark Checks",
			description: `${FORENSIC_INFO.upsampling} ${FORENSIC_INFO.landmark}`,
		},
		{
			title: "Texture + Structural Checks",
			description: `${FORENSIC_INFO.texture} ${FORENSIC_INFO.compression} ${FORENSIC_INFO.edge}`,
		},
	];

	return (
		<div ref={containerRef} className="min-h-screen bg-fortify-bg relative">
			<div className="absolute inset-0 grid-bg opacity-50" />
			<DeleteModal
				isOpen={showDeleteModal}
				filename={imageData.filename}
				onConfirm={handleDeleteConfirm}
				onCancel={() => setShowDeleteModal(false)}
				isDeleting={deleting}
			/>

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
						className="btn-ghost !py-2 !px-4 !text-xs">
						Back to Dashboard
					</Link>
				</div>
			</nav>

			<main
				id="report-body"
				className="relative z-10 max-w-6xl mx-auto px-6 py-8">
				<div className="detail-fade mb-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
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
							className="btn-ghost !py-2 !px-4 !text-xs">
							{reanalyzing ? "Analyzing..." : "Re-Analyze"}
						</button>
						<button
							onClick={() => setShowDeleteModal(true)}
							className="px-4 py-2 rounded-lg font-display font-semibold text-xs uppercase tracking-wider border border-fortify-danger/30 text-fortify-danger hover:bg-fortify-danger/10 transition-all duration-200">
							Delete
						</button>
					</div>
				</div>

				<div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
					<div className="space-y-6">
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
									className={`w-full max-h-[500px] object-contain transition-opacity duration-500 ${imageLoaded ? "opacity-100" : "opacity-0"}`}
									onLoad={() => setImageLoaded(true)}
								/>
							</div>
						</div>

						<div className="detail-fade glass-card p-6">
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

						<div className="detail-fade glass-card p-4">
							<h3 className="font-display text-xs uppercase tracking-wider text-fortify-muted mb-3">
								Quick Actions
							</h3>
							<div className="space-y-2">
								<Link
									href="/upload"
									className="w-full flex items-center gap-3 p-3 rounded-lg border border-fortify-border hover:border-fortify-accent/30 hover:bg-fortify-accent/5 transition-all duration-200">
									Upload New Scan
								</Link>
								<Link
									href="/dashboard"
									className="w-full flex items-center gap-3 p-3 rounded-lg border border-fortify-border hover:border-fortify-accent/30 hover:bg-fortify-accent/5 transition-all duration-200">
									View All Scans
								</Link>
								{result && (
									<>
										<button
											onClick={handleExportPDF}
											className="w-full text-left p-3 rounded-lg border border-fortify-border hover:border-fortify-accent/30 hover:bg-fortify-accent/5 transition-all duration-200 text-fortify-text">
											Download PDF Report
										</button>
										<button
											onClick={handleExportJSON}
											className="w-full text-left p-3 rounded-lg border border-fortify-border hover:border-fortify-accent/30 hover:bg-fortify-accent/5 transition-all duration-200 text-fortify-text">
											Download JSON Report
										</button>
									</>
								)}
							</div>
						</div>
					</div>

					<div className="detail-fade space-y-6">
						{!result ? (
							<div className="glass-card p-8 min-h-[360px] flex flex-col items-center justify-center">
								<p className="font-body text-sm text-fortify-muted text-center">
									This image has not been analyzed yet.
								</p>
								<button
									onClick={handleReanalyze}
									disabled={reanalyzing}
									className="btn-glow mt-4 !py-2.5 !px-5 !text-xs">
									{reanalyzing ? "Analyzing..." : "Run Analysis Now"}
								</button>
							</div>
						) : mlResult ? (
							<div
								ref={resultRef}
								className="glass-card overflow-hidden">
								<div
									className={`p-5 border-b ${isAuthentic ? "border-fortify-success/20 bg-fortify-success/5" : "border-fortify-danger/20 bg-fortify-danger/5"}`}>
									<div className="flex items-center justify-between">
										<div>
											<p className="font-display text-xs uppercase tracking-wider text-fortify-muted">
												Verdict
											</p>
											<p
												className={`font-display text-lg font-bold ${isAuthentic ? "text-fortify-success" : "text-fortify-danger"}`}>
												{mlResult.prediction}
											</p>
										</div>
										<span className="px-3 py-1 rounded-lg text-[10px] font-mono font-semibold border bg-fortify-accent/10 text-fortify-accent border-fortify-accent/20">
											{mlResult.detection_reliability}
										</span>
									</div>
								</div>
								<div className="p-5 space-y-4">
									<div className="glass-card p-4 !bg-fortify-bg/50">
										<p className="font-mono text-xs text-fortify-muted uppercase tracking-wider mb-2">
											Analysis
										</p>
										<p className="font-body text-sm text-fortify-text leading-relaxed">
											{mlResult.explanation}
										</p>
									</div>

									<div className="grid grid-cols-2 gap-3">
										<div className="p-3 rounded-lg bg-fortify-bg/40 border border-fortify-border/40">
											<p className="font-mono text-[9px] text-fortify-muted uppercase mb-1">
												Face Detected
											</p>
											<p className="font-mono text-xs text-fortify-text">
												{mlResult.face_detected ? "Yes" : "No"}
											</p>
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

									<div className="space-y-2.5">
										<ProgressRow
											title="Error Level Analysis"
											tooltip={FORENSIC_INFO.ela}
											score={mlResult.ela_score}
											interpretation={mlResult.ela_interpretation}
											color={scoreColor(mlResult.ela_score, true)}
										/>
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
													) || "--"}
												</span>
											</div>
											<p className="font-mono text-[10px] text-fortify-muted/60 mb-2">
												{mlResult.sensor_noise
													?.noise_interpretation ||
													"Not available"}
											</p>
											<div className="flex justify-between items-center mb-1">
												<span className="font-mono text-[10px] text-fortify-muted">
													PRNU Pattern
													<InfoTooltip text={FORENSIC_INFO.prnu} />
												</span>
												<span className="font-mono text-[10px] font-semibold text-fortify-muted">
													{mlResult.sensor_noise?.prnu_score?.toFixed(
														4,
													) || "--"}
												</span>
											</div>
											<p className="font-mono text-[10px] text-fortify-muted/60">
												{mlResult.sensor_noise
													?.prnu_interpretation || "Not available"}
											</p>
											{normalizeImageSource(
												mlResult.noise_image,
											) && (
												<p className="mt-2 font-mono text-[10px] text-fortify-accent/80">
													Noise Residual available in artifact
													gallery below
												</p>
											)}
										</div>
										<ProgressRow
											title="GAN Upsampling"
											tooltip={FORENSIC_INFO.upsampling}
											score={
												mlResult.upsampling_analysis
													?.upsampling_score
											}
											interpretation={
												mlResult.upsampling_analysis
													?.upsampling_interpretation
											}
											color={scoreColor(
												mlResult.upsampling_analysis
													?.upsampling_score ?? 0,
												true,
											)}
										/>
										<ProgressRow
											title="Facial Landmarks"
											tooltip={FORENSIC_INFO.landmark}
											score={
												mlResult.landmark_analysis?.landmark_score
											}
											interpretation={
												mlResult.landmark_analysis
													?.landmark_interpretation
											}
											color={scoreColor(
												mlResult.landmark_analysis
													?.landmark_score ?? 0,
												true,
											)}
										/>
										<ProgressRow
											title="Texture Analysis"
											tooltip={FORENSIC_INFO.texture}
											score={
												mlResult.texture_analysis?.texture_score
											}
											interpretation={
												mlResult.texture_analysis
													?.texture_interpretation
											}
											color={scoreColor(
												mlResult.texture_analysis?.texture_score ??
													0,
												true,
											)}
										/>
										{normalizeImageSource(mlResult.ela_image) && (
											<p className="font-mono text-[10px] text-fortify-accent/80">
												ELA Artifact available in artifact gallery
												below
											</p>
										)}
										{normalizeImageSource(
											mlResult.upsampling_image,
										) && (
											<p className="font-mono text-[10px] text-fortify-accent/80">
												Upsampling Artifact available in artifact
												gallery below
											</p>
										)}
										{forensicMetrics && (
											<>
												<ProgressRow
													title="Compression"
													tooltip={FORENSIC_INFO.compression}
													score={forensicMetrics.compressionScore}
													interpretation={`${forensicMetrics.compressionScore}%`}
													color={scoreColor(
														forensicMetrics.compressionScore,
													)}
												/>
												<ProgressRow
													title="Edge Consistency"
													tooltip={FORENSIC_INFO.edge}
													score={forensicMetrics.edgeScore}
													interpretation={`${forensicMetrics.edgeScore}%`}
													color={scoreColor(
														forensicMetrics.edgeScore,
													)}
												/>
											</>
										)}
									</div>

									<div className="p-3 rounded-lg border border-fortify-border/40 bg-fortify-bg/40">
										<p className="font-mono text-[10px] text-fortify-muted/60 leading-relaxed">
											Verdict determined by custom EfficientNet-B3
											with SE attention, fused with 6 forensic
											modules: Error Level Analysis, sensor
											noise/PRNU, GAN upsampling detection, facial
											landmark consistency, and GLCM texture
											analysis.
										</p>
									</div>
								</div>
							</div>
						) : (
							<div className="glass-card overflow-hidden">
								<div
									className={`p-5 border-b ${isAuthentic ? "border-fortify-success/20 bg-fortify-success/5" : "border-fortify-danger/20 bg-fortify-danger/5"}`}>
									<p className="font-display text-xs uppercase tracking-wider text-fortify-muted">
										Verdict
									</p>
									<p
										className={`font-display text-lg font-bold ${isAuthentic ? "text-fortify-success" : "text-fortify-danger"}`}>
										{result.label}
									</p>
								</div>
								<div className="p-5 space-y-4">
									<div className="glass-card p-4 !bg-fortify-bg/50">
										<p className="font-mono text-xs text-fortify-muted uppercase tracking-wider mb-2">
											Analysis
										</p>
										<p className="font-body text-sm text-fortify-text leading-relaxed">
											{result.details}
										</p>
									</div>
									<div className="p-4 rounded-lg border border-fortify-warning/30 bg-fortify-warning/5">
										<p className="font-mono text-[10px] text-fortify-warning leading-relaxed">
											This saved scan was created before the full
											forensic payload was persisted. Re-analyze this
											image to load the same ELA, noise, upsampling,
											landmark, texture, and artifact gallery data
											shown on the upload page.
										</p>
									</div>
								</div>
							</div>
						)}

						{result?.createdAt && (
							<div className="detail-fade glass-card p-4">
								<p className="font-mono text-xs text-fortify-muted">
									Analysis completed {formatDate(result.createdAt)}
								</p>
							</div>
						)}
					</div>
				</div>

				{bottomArtifacts.length > 0 && (
					<div className="mt-6 detail-fade">
						<div
							className={`grid gap-4 ${bottomArtifacts.length === 1 ? "grid-cols-1" : "grid-cols-1 md:grid-cols-3"}`}>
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

			{result && (
				<div
					ref={pdfReportRef}
					className="fixed -left-[9999px] top-0 w-[794px] bg-[#f4efe6] text-slate-900">
					<div
						data-pdf-page
						className="w-[794px] min-h-[1123px] bg-[#f4efe6] p-8">
						<div className="rounded-[28px] overflow-hidden border border-[#d8cfc2] bg-white shadow-[0_24px_80px_rgba(39,32,24,0.12)]">
							<div className="bg-[linear-gradient(135deg,#16362f_0%,#245347_55%,#d6b37a_100%)] px-8 py-7 text-white">
								<div className="grid grid-cols-1 gap-3">
									<p className="text-[18px] font-semibold uppercase tracking-[0.28em] text-white/85">
										FortifyAI Scan Report
									</p>
									<div className="w-full max-w-[320px] rounded-2xl border border-white/15 bg-white/10 px-5 py-4">
										<p className="text-[11px] uppercase tracking-[0.22em] text-white/65">
											Prediction
										</p>
										<p className="mt-2 text-[22px] font-semibold leading-tight">
											{mlResult?.prediction || result.label}
										</p>
									</div>
								</div>
							</div>

							<div className="p-8 space-y-7">
								<div className="grid grid-cols-[1.35fr_0.95fr] gap-6">
									<div className="rounded-[24px] border border-[#e8dfd3] bg-[#fbf8f3] p-4">
										<p className="text-[11px] uppercase tracking-[0.28em] text-slate-500 mb-3">
											Source Image
										</p>
										<img
											src={imageData.url}
											alt={imageData.filename}
											crossOrigin="anonymous"
											className="w-full max-h-[340px] object-contain rounded-[18px] border border-[#ddd2c3] bg-white"
										/>
									</div>
									<div className="rounded-[24px] border border-[#e8dfd3] bg-white p-5">
										<p className="text-[11px] uppercase tracking-[0.28em] text-slate-500 mb-4">
											Scan Details
										</p>
										<div className="space-y-3">
											{fileMeta.map((item) => (
												<div
													key={item.label}
													className="rounded-2xl border border-[#efe7dc] bg-[#fcfaf7] px-4 py-3">
													<p className="text-[10px] uppercase tracking-[0.22em] text-slate-400">
														{item.label}
													</p>
													<p className="mt-1 text-sm leading-relaxed text-slate-800 break-all">
														{item.value}
													</p>
												</div>
											))}
										</div>
									</div>
								</div>

								{(mlResult?.explanation || result.details) && (
									<div className="rounded-[24px] border border-[#e8dfd3] bg-[#fffdfa] p-6">
										<p className="text-[11px] uppercase tracking-[0.28em] text-slate-500 mb-3">
											Explanation
										</p>
										<p className="text-[14px] leading-7 text-slate-700 whitespace-pre-wrap">
											{mlResult?.explanation || result.details}
										</p>
									</div>
								)}
							</div>
						</div>
					</div>

					<div
						data-pdf-page
						className="w-[794px] bg-[#f4efe6] p-8">
						<div className="rounded-[28px] overflow-hidden border border-[#d8cfc2] bg-white shadow-[0_24px_80px_rgba(39,32,24,0.12)]">
							<div className="p-8 space-y-7">
								<div className="rounded-[24px] border border-[#d8cfc2] bg-[linear-gradient(135deg,#16362f_0%,#245347_55%,#d6b37a_100%)] px-6 py-5 text-white">
									<p className="text-[22px] font-semibold tracking-[0.08em]">
										Core Signals
									</p>
									<p className="mt-2 text-[12px] text-white/75">
										Primary verdict indicators captured for this scan.
									</p>
								</div>
								<div
									className="rounded-[24px] border border-[#e8dfd3] bg-white p-6">
									<p className="text-[11px] uppercase tracking-[0.28em] text-slate-500 mb-4">
										{coreSignalsGroup.title}
									</p>
									<div className="grid grid-cols-2 gap-4">
										{coreSignalsGroup.items.map((item) => (
											<div
												key={`${coreSignalsGroup.title}-${item.label}`}
												className="rounded-2xl border border-[#efe7dc] bg-[#fcfaf7] px-4 py-4">
												<p className="text-[10px] uppercase tracking-[0.22em] text-slate-400">
													{item.label}
												</p>
												<p className="mt-2 text-xl font-semibold text-slate-900 break-all">
													{item.value}
												</p>
												<p className="mt-2 text-[12px] leading-5 text-slate-500">
													{item.interpretation || " "}
												</p>
											</div>
										))}
									</div>
								</div>

								<div className="grid grid-cols-2 gap-4">
									<div className="rounded-[24px] border border-[#e2d6c7] bg-[#faf5ed] p-6">
										<p className="text-[11px] uppercase tracking-[0.28em] text-slate-500 mb-4">
											Scan Highlights
										</p>
										<div className="space-y-3">
											<div className="rounded-2xl border border-[#eadfce] bg-[#fffaf3] px-4 py-3">
												<p className="text-[10px] uppercase tracking-[0.2em] text-slate-400">
													Report ID
												</p>
												<p className="mt-1 text-sm leading-relaxed text-slate-700">
													{imageData.id.slice(-8).toUpperCase()}
												</p>
											</div>
											<div className="rounded-2xl border border-[#eadfce] bg-[#fffaf3] px-4 py-3">
												<p className="text-[10px] uppercase tracking-[0.2em] text-slate-400">
													Scanned On
												</p>
												<p className="mt-1 text-sm leading-relaxed text-slate-700">
													{formatDate(imageData.createdAt)}
												</p>
											</div>
											<div className="rounded-2xl border border-[#eadfce] bg-[#fffaf3] px-4 py-3">
												<p className="text-[10px] uppercase tracking-[0.2em] text-slate-400">
													Artifacts Available
												</p>
												<p className="mt-1 text-sm leading-relaxed text-slate-700">
													{bottomArtifacts.length
														? `${bottomArtifacts.length} visual panels included`
														: "No artifact panels available"}
												</p>
											</div>
										</div>
									</div>
									<div className="rounded-[24px] border border-[#e2d6c7] bg-[#faf5ed] p-6">
										<p className="text-[11px] uppercase tracking-[0.28em] text-slate-500 mb-4">
											How To Read
										</p>
										<div className="space-y-4">
											<div className="rounded-2xl border border-[#eadfce] bg-[#fffaf3] px-4 py-3">
												<p className="text-[10px] uppercase tracking-[0.2em] text-slate-400">
													Verdict
												</p>
												<p className="mt-1 text-sm leading-relaxed text-slate-700">
													The prediction summarizes the strongest combined signal across the model and the supporting forensic checks.
												</p>
											</div>
											<div className="rounded-2xl border border-[#eadfce] bg-[#fffaf3] px-4 py-3">
												<p className="text-[10px] uppercase tracking-[0.2em] text-slate-400">
													Signal Cards
												</p>
												<p className="mt-1 text-sm leading-relaxed text-slate-700">
													Use these cards as the quick summary layer before moving into the deeper forensic breakdown on the next page.
												</p>
											</div>
										</div>
									</div>
								</div>
							</div>
						</div>
					</div>

					<div
						data-pdf-page
						className="w-[794px] bg-[#f4efe6] p-8">
						<div className="rounded-[28px] overflow-hidden border border-[#d8cfc2] bg-white shadow-[0_24px_80px_rgba(39,32,24,0.12)]">
							<div className="p-8 space-y-7">
								<div className="rounded-[24px] border border-[#d8cfc2] bg-[linear-gradient(135deg,#16362f_0%,#245347_55%,#d6b37a_100%)] px-6 py-5 text-white">
									<p className="text-[22px] font-semibold tracking-[0.08em]">
										Forensic Signals
									</p>
									<p className="mt-2 text-[12px] text-white/75">
										Expanded forensic module readings and metadata context.
									</p>
								</div>
								<div
									className="rounded-[24px] border border-[#e8dfd3] bg-white p-6">
									<p className="text-[11px] uppercase tracking-[0.28em] text-slate-500 mb-4">
										Forensic Signals
									</p>
									<div className="grid grid-cols-2 gap-4">
										{forensicModulesGroup.items.map((item) => (
											<div
												key={`${forensicModulesGroup.title}-${item.label}`}
												className="rounded-2xl border border-[#efe7dc] bg-[#fcfaf7] px-4 py-4">
												<p className="text-[10px] uppercase tracking-[0.22em] text-slate-400">
													{item.label}
												</p>
												<p className="mt-2 text-xl font-semibold text-slate-900 break-all">
													{item.value}
												</p>
												<p className="mt-2 text-[12px] leading-5 text-slate-500">
													{item.interpretation || " "}
												</p>
											</div>
										))}
									</div>
								</div>
							</div>
						</div>
					</div>

					<div
						data-pdf-page
						className="w-[794px] bg-[#f4efe6] p-8">
						<div className="rounded-[28px] overflow-hidden border border-[#d8cfc2] bg-white shadow-[0_24px_80px_rgba(39,32,24,0.12)]">
							<div className="p-8 space-y-7">
								<div className="rounded-[24px] border border-[#d8cfc2] bg-[linear-gradient(135deg,#16362f_0%,#245347_55%,#d6b37a_100%)] px-6 py-5 text-white">
									<p className="text-[22px] font-semibold tracking-[0.08em]">
										Forensic Context
									</p>
									<p className="mt-2 text-[12px] text-white/75">
										Metadata, guidance, and interpretation notes for the forensic findings.
									</p>
								</div>

								{metadataEntries.length > 0 && (
									<div
										className="rounded-[24px] border border-[#e2d6c7] bg-[#faf5ed] p-6">
										<div className="flex items-center justify-between gap-4 mb-4">
											<p className="text-[11px] uppercase tracking-[0.28em] text-slate-500">
												Image Metadata
											</p>
											<span className="rounded-full border border-[#d9cebc] bg-[#fbf5ea] px-3 py-1 text-[10px] uppercase tracking-[0.18em] text-slate-600">
												{richMetadata ? "Rich metadata" : "Minimal metadata"}
											</span>
										</div>
										<div className="grid grid-cols-2 gap-3">
											{metadataEntries.map(([key, value]) => (
												<div
													key={key}
													className="rounded-2xl border border-[#efe7dc] bg-[#fcfaf7] px-4 py-3">
													<p className="text-[10px] uppercase tracking-[0.22em] text-slate-400">
														{humanizeKey(key)}
													</p>
													<p className="mt-1 text-sm leading-relaxed text-slate-700 break-all">
														{String(value)}
													</p>
												</div>
											))}
										</div>
									</div>
								)}

								<div className="rounded-[24px] border border-[#e8dfd3] bg-[#fffdfa] p-6">
									<p className="text-[11px] uppercase tracking-[0.28em] text-slate-500 mb-4">
										Forensic Reading Guide
									</p>
									<div className="grid grid-cols-2 gap-4">
										{pdfForensicGuide.map((item) => (
											<div
												key={item.title}
												className="rounded-2xl border border-[#eadfce] bg-[#fffaf3] px-4 py-4">
												<p className="text-[10px] uppercase tracking-[0.2em] text-slate-400">
													{item.title}
												</p>
												<p className="mt-2 text-sm leading-6 text-slate-700">
													{item.description}
												</p>
											</div>
										))}
									</div>
								</div>

								<div className="rounded-[24px] border border-[#e2d6c7] bg-[#faf5ed] p-6">
									<p className="text-[11px] uppercase tracking-[0.28em] text-slate-500 mb-4">
										Interpretation Notes
									</p>
									<div className="grid grid-cols-2 gap-4">
										<div className="rounded-2xl border border-[#eadfce] bg-[#fffaf3] px-4 py-4">
											<p className="text-[10px] uppercase tracking-[0.2em] text-slate-400">
												Metadata Context
											</p>
											<p className="mt-2 text-sm leading-6 text-slate-700">
												Metadata presence helps confirm capture history, but it should be interpreted alongside the forensic signals rather than on its own.
											</p>
										</div>
										<div className="rounded-2xl border border-[#eadfce] bg-[#fffaf3] px-4 py-4">
											<p className="text-[10px] uppercase tracking-[0.2em] text-slate-400">
												Combined Reading
											</p>
											<p className="mt-2 text-sm leading-6 text-slate-700">
												No single module determines the result by itself. The final verdict comes from how the model output and forensic modules agree together.
											</p>
										</div>
									</div>
								</div>
							</div>
						</div>
					</div>

					{bottomArtifacts.length > 0 && (
						<div
							data-pdf-page
							className="w-[794px] min-h-[1123px] bg-[#f4efe6] p-8">
							<div className="rounded-[28px] overflow-hidden border border-[#d8cfc2] bg-white shadow-[0_24px_80px_rgba(39,32,24,0.12)]">
								<div className="p-8 space-y-7">
									<div className="rounded-[24px] border border-[#d8cfc2] bg-[linear-gradient(135deg,#16362f_0%,#245347_55%,#d6b37a_100%)] px-6 py-5 text-white">
										<p className="text-[22px] font-semibold tracking-[0.08em]">
											Generated Artifacts
										</p>
										<p className="mt-2 text-[12px] text-white/75">
											Model-generated visual evidence panels for the scan.
										</p>
									</div>
									<div className="rounded-[24px] border border-[#e8dfd3] bg-[#fffdfa] p-6">
										<p className="text-[11px] uppercase tracking-[0.28em] text-slate-500 mb-4">
											Generated Artifacts
										</p>
										<div className="grid grid-cols-2 gap-4">
											{bottomArtifacts.map((artifact) => (
												<div
													key={artifact.title}
													className="rounded-[22px] border border-[#e8dfd3] bg-white p-4">
													<div className="flex items-center justify-between gap-3 mb-3">
														<p className="text-sm font-semibold text-slate-900">
															{artifact.title}
														</p>
														<span className="rounded-full border border-[#d7ccb9] bg-[#f6efe4] px-2.5 py-1 text-[10px] uppercase tracking-[0.16em] text-slate-600">
															{artifact.badge}
														</span>
													</div>
													<div className="overflow-hidden rounded-[18px] border border-[#ebe2d7] bg-[#fbf8f3]">
														<img
															src={artifact.src}
															alt={artifact.title}
															crossOrigin="anonymous"
															className="w-full h-[220px] object-cover"
														/>
													</div>
													<p className="mt-3 text-[12px] leading-5 text-slate-500">
														{artifact.description}
													</p>
												</div>
											))}
										</div>
									</div>
											</div>
										</div>
									</div>
								)}
							</div>
			)}
		</div>
	);
}
