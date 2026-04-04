// app/dashboard/page.tsx
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "react-toastify";
import gsap from "gsap";
import Link from "next/link";
import Skeleton, { SkeletonTheme } from "react-loading-skeleton";
import "react-loading-skeleton/dist/skeleton.css";
import { isAuthenticPrediction } from "@/lib/mlResponse";

interface AnalysisResult {
	id: string;
	score: number;
	label: string;
	details: string;
}
interface UploadedImage {
	id: string;
	filename: string;
	url: string;
	size: number;
	mimeType: string;
	createdAt: string;
	result: AnalysisResult | null;
}
interface UserSession {
	userId: string;
	name: string;
	email: string;
}
interface FeedbackForm {
	rating: number;
	accuracy: string;
	usability: string;
	feature: string;
	suggestion: string;
	recommend: boolean | null;
}
type FilterStatus = "all" | "authentic" | "flagged" | "pending";
type SortOption = "newest" | "oldest" | "score-high" | "score-low";
interface UploadStats {
	total: number;
	authentic: number;
	flagged: number;
	pending: number;
}
interface PaginationMeta {
	page: number;
	pageSize: number;
	total: number;
	totalPages: number;
	hasPreviousPage: boolean;
	hasNextPage: boolean;
}
interface UploadsResponse {
	user: UserSession;
	images: UploadedImage[];
	pagination?: PaginationMeta;
	error?: string;
}
interface UploadStatsResponse {
	stats: UploadStats;
	error?: string;
}

const inFlightUploadRequests = new Map<string, Promise<UploadsResponse>>();
const inFlightStatsRequests = new Map<string, Promise<UploadStatsResponse>>();

function fetchUploadsOnce(queryString: string) {
	const requestKey = `/api/uploads?${queryString}`;
	const existingRequest = inFlightUploadRequests.get(requestKey);
	if (existingRequest) return existingRequest;

	const request = fetch(requestKey)
		.then(async (res) => {
			const data = (await res.json().catch(() => ({}))) as UploadsResponse;
			if (!res.ok) {
				const error = new Error(
					data.error || "Failed to load scans",
				) as Error & {
					status?: number;
				};
				error.status = res.status;
				throw error;
			}
			return data;
		})
		.finally(() => {
			inFlightUploadRequests.delete(requestKey);
		});

	inFlightUploadRequests.set(requestKey, request);
	return request;
}

function fetchUploadStatsOnce() {
	const requestKey = "/api/uploads/stats";
	const existingRequest = inFlightStatsRequests.get(requestKey);
	if (existingRequest) return existingRequest;

	const request = fetch(requestKey)
		.then(async (res) => {
			const data = (await res
				.json()
				.catch(() => ({}))) as UploadStatsResponse;
			if (!res.ok) {
				const error = new Error(
					data.error || "Failed to load scan stats",
				) as Error & {
					status?: number;
				};
				error.status = res.status;
				throw error;
			}
			return data;
		})
		.finally(() => {
			inFlightStatsRequests.delete(requestKey);
		});

	inFlightStatsRequests.set(requestKey, request);
	return request;
}

function DashboardCardSkeleton() {
	return (
		<div className="glass-card overflow-hidden border border-fortify-border/80">
			<div className="h-40 bg-fortify-bg/70 p-3">
				<div className="flex items-start justify-between">
					<Skeleton width={84} height={24} borderRadius={999} />
					<Skeleton width={74} height={24} borderRadius={999} />
				</div>
				<div className="mt-16">
					<Skeleton width={120} height={28} borderRadius={12} />
				</div>
			</div>
			<div className="p-4">
				<Skeleton height={16} width="72%" borderRadius={8} />
				<div className="mt-3 flex items-center gap-2">
					<Skeleton height={12} width={68} borderRadius={6} />
					<Skeleton height={10} width={6} circle />
					<Skeleton height={12} width={54} borderRadius={6} />
				</div>
			</div>
		</div>
	);
}

// ─── Star Rating ──────────────────────────────────────────
function StarRating({
	value,
	onChange,
}: {
	value: number;
	onChange: (v: number) => void;
}) {
	const [hovered, setHovered] = useState(0);
	return (
		<div className="flex gap-1">
			{[1, 2, 3, 4, 5].map((star) => (
				<button
					key={star}
					type="button"
					onClick={() => onChange(star)}
					onMouseEnter={() => setHovered(star)}
					onMouseLeave={() => setHovered(0)}
					className="text-2xl transition-transform duration-100 hover:scale-110">
					<span
						className={
							(hovered || value) >= star
								? "text-yellow-400"
								: "text-fortify-border"
						}>
						★
					</span>
				</button>
			))}
		</div>
	);
}

// ─── Feedback Modal ───────────────────────────────────────
function FeedbackModal({ onClose }: { onClose: () => void }) {
	const [form, setForm] = useState<FeedbackForm>({
		rating: 0,
		accuracy: "",
		usability: "",
		feature: "",
		suggestion: "",
		recommend: null,
	});
	const [step, setStep] = useState(1);
	const [isSubmitting, setIsSubmitting] = useState(false);
	const [submitted, setSubmitted] = useState(false);

	const update = (key: keyof FeedbackForm, value: any) =>
		setForm((p) => ({ ...p, [key]: value }));

	const canProceed = () => {
		if (step === 1)
			return (
				form.rating > 0 && form.accuracy !== "" && form.usability !== ""
			);
		if (step === 2) return form.feature !== "";
		if (step === 3)
			return form.suggestion.trim().length > 0 && form.recommend !== null;
		return false;
	};

	const handleSubmit = async () => {
		setIsSubmitting(true);
		try {
			const res = await fetch("/api/feedback", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(form),
			});
			const json = await res.json();
			if (!res.ok) {
				toast.error(json.error || "Failed to submit");
				return;
			}
			setSubmitted(true);
		} catch {
			toast.error("Network error. Please try again.");
		} finally {
			setIsSubmitting(false);
		}
	};

	const Opt = ({
		value,
		current,
		onClick,
		children,
	}: {
		value: string;
		current: string;
		onClick: () => void;
		children: React.ReactNode;
	}) => (
		<button
			type="button"
			onClick={onClick}
			className={`px-4 py-2.5 rounded-lg font-mono text-xs border transition-all duration-200 ${
				current === value
					? "bg-fortify-accent/15 text-fortify-accent border-fortify-accent/40"
					: "bg-fortify-bg border-fortify-border text-fortify-muted hover:border-fortify-accent/30 hover:text-fortify-text"
			}`}>
			{children}
		</button>
	);

	return (
		<div className="fixed inset-0 z-50 flex items-center justify-center px-4">
			<div
				className="absolute inset-0 bg-black/70 backdrop-blur-sm"
				onClick={onClose}
			/>
			<div className="relative glass-card w-full max-w-lg p-8 z-10">
				{/* ── Success Screen ── */}
				{submitted ? (
					<div className="text-center py-6">
						<div className="w-20 h-20 mx-auto mb-6 rounded-full border border-fortify-success/30 bg-fortify-success/10 flex items-center justify-center">
							<svg
								className="w-10 h-10 text-fortify-success"
								fill="none"
								viewBox="0 0 24 24"
								stroke="currentColor"
								strokeWidth={1.5}>
								<path
									strokeLinecap="round"
									strokeLinejoin="round"
									d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
								/>
							</svg>
						</div>
						<h3 className="font-display text-2xl font-bold text-fortify-text mb-2">
							Thank You! 🎉
						</h3>
						<p className="font-body text-sm text-fortify-muted mb-2">
							Your feedback has been submitted successfully.
						</p>
						<p className="font-body text-xs text-fortify-muted mb-8">
							We appreciate you helping us improve FortifyAI.
						</p>
						<button
							onClick={onClose}
							className="btn-glow px-8 py-2.5 text-sm">
							Back to Dashboard
						</button>
					</div>
				) : (
					<>
						{/* Header */}
						<div className="flex items-center justify-between mb-6">
							<div>
								<h3 className="font-display text-xl font-bold text-fortify-text">
									Share Your Feedback
								</h3>
								<p className="font-body text-xs text-fortify-muted mt-1">
									Help us improve FortifyAI — Step {step} of 3
								</p>
							</div>
							<button
								onClick={onClose}
								className="text-fortify-muted hover:text-fortify-text transition-colors">
								<svg
									className="w-5 h-5"
									fill="none"
									viewBox="0 0 24 24"
									stroke="currentColor"
									strokeWidth={2}>
									<path
										strokeLinecap="round"
										strokeLinejoin="round"
										d="M6 18L18 6M6 6l12 12"
									/>
								</svg>
							</button>
						</div>

						{/* Progress */}
						<div className="flex gap-1.5 mb-8">
							{[1, 2, 3].map((s) => (
								<div
									key={s}
									className={`h-1 flex-1 rounded-full transition-all duration-300 ${s <= step ? "bg-fortify-accent" : "bg-fortify-border"}`}
								/>
							))}
						</div>

						{/* Step 1 */}
						{step === 1 && (
							<div className="space-y-6">
								<div>
									<label className="block font-mono text-xs text-fortify-muted uppercase tracking-wider mb-3">
										How would you rate FortifyAI overall?
									</label>
									<StarRating
										value={form.rating}
										onChange={(v) => update("rating", v)}
									/>
									{form.rating > 0 && (
										<p className="font-body text-xs text-fortify-muted mt-2">
											{
												[
													"",
													"Poor",
													"Fair",
													"Good",
													"Very Good",
													"Excellent",
												][form.rating]
											}
										</p>
									)}
								</div>
								<div>
									<label className="block font-mono text-xs text-fortify-muted uppercase tracking-wider mb-3">
										How accurate was the deepfake detection?
									</label>
									<div className="flex flex-wrap gap-2">
										{[
											"Very Accurate",
											"Accurate",
											"Neutral",
											"Inaccurate",
										].map((o) => (
											<Opt
												key={o}
												value={o}
												current={form.accuracy}
												onClick={() => update("accuracy", o)}>
												{o}
											</Opt>
										))}
									</div>
								</div>
								<div>
									<label className="block font-mono text-xs text-fortify-muted uppercase tracking-wider mb-3">
										How easy was the app to use?
									</label>
									<div className="flex flex-wrap gap-2">
										{[
											"Very Easy",
											"Easy",
											"Neutral",
											"Difficult",
										].map((o) => (
											<Opt
												key={o}
												value={o}
												current={form.usability}
												onClick={() => update("usability", o)}>
												{o}
											</Opt>
										))}
									</div>
								</div>
							</div>
						)}

						{/* Step 2 */}
						{step === 2 && (
							<div className="space-y-6">
								<div>
									<label className="block font-mono text-xs text-fortify-muted uppercase tracking-wider mb-3">
										Which feature did you find most useful?
									</label>
									<div className="flex flex-wrap gap-2">
										{[
											"Deepfake Detection",
											"Analysis Score",
											"Scan History",
											"Result Details",
											"Fast Processing",
											"Easy Upload",
										].map((o) => (
											<Opt
												key={o}
												value={o}
												current={form.feature}
												onClick={() => update("feature", o)}>
												{o}
											</Opt>
										))}
									</div>
								</div>
								<div className="rounded-xl border border-fortify-accent/20 bg-fortify-accent/5 p-4">
									<p className="font-body text-xs text-fortify-muted">
										💡 Your response helps us prioritize what to build
										next.
									</p>
								</div>
							</div>
						)}

						{/* Step 3 */}
						{step === 3 && (
							<div className="space-y-6">
								<div>
									<label className="block font-mono text-xs text-fortify-muted uppercase tracking-wider mb-3">
										Any suggestions to improve FortifyAI?
									</label>
									<textarea
										value={form.suggestion}
										onChange={(e) =>
											update("suggestion", e.target.value)
										}
										placeholder="Tell us what you'd like to see improved or added..."
										rows={4}
										className="input-field resize-none text-sm w-full"
									/>
									<p className="font-mono text-xs text-fortify-muted mt-1 text-right">
										{form.suggestion.length} / 500
									</p>
								</div>
								<div>
									<label className="block font-mono text-xs text-fortify-muted uppercase tracking-wider mb-3">
										Would you recommend FortifyAI to others?
									</label>
									<div className="flex gap-3">
										<button
											type="button"
											onClick={() => update("recommend", true)}
											className={`flex-1 py-3 rounded-xl font-mono text-sm border transition-all duration-200 flex items-center justify-center gap-2 ${form.recommend === true ? "bg-fortify-success/15 text-fortify-success border-fortify-success/40" : "bg-fortify-bg border-fortify-border text-fortify-muted hover:border-fortify-success/30"}`}>
											👍 Yes, definitely!
										</button>
										<button
											type="button"
											onClick={() => update("recommend", false)}
											className={`flex-1 py-3 rounded-xl font-mono text-sm border transition-all duration-200 flex items-center justify-center gap-2 ${form.recommend === false ? "bg-fortify-danger/15 text-fortify-danger border-fortify-danger/40" : "bg-fortify-bg border-fortify-border text-fortify-muted hover:border-fortify-danger/30"}`}>
											👎 Not really
										</button>
									</div>
								</div>
							</div>
						)}

						{/* Nav Buttons */}
						<div className="flex items-center justify-between mt-8">
							{step > 1 ? (
								<button
									type="button"
									onClick={() => setStep((s) => s - 1)}
									className="font-mono text-xs text-fortify-muted hover:text-fortify-text border border-fortify-border hover:border-fortify-accent/30 px-5 py-2.5 rounded-lg transition-colors">
									← Back
								</button>
							) : (
								<div />
							)}
							{step < 3 ? (
								<button
									type="button"
									onClick={() => setStep((s) => s + 1)}
									disabled={!canProceed()}
									className={`btn-glow px-6 py-2.5 text-sm ${!canProceed() ? "opacity-40 cursor-not-allowed" : ""}`}>
									Next →
								</button>
							) : (
								<button
									type="button"
									onClick={handleSubmit}
									disabled={!canProceed() || isSubmitting}
									className={`btn-glow px-6 py-2.5 text-sm flex items-center gap-2 ${!canProceed() || isSubmitting ? "opacity-40 cursor-not-allowed" : ""}`}>
									{isSubmitting ? (
										<>
											<svg
												className="w-4 h-4 animate-spin"
												viewBox="0 0 24 24"
												fill="none">
												<circle
													cx="12"
													cy="12"
													r="10"
													stroke="currentColor"
													strokeWidth="3"
													strokeDasharray="31.4"
													strokeLinecap="round"
												/>
											</svg>
											Submitting...
										</>
									) : (
										"Submit Feedback ✓"
									)}
								</button>
							)}
						</div>
					</>
				)}
			</div>
		</div>
	);
}

function LogoutConfirmModal({
	onConfirm,
	onCancel,
}: {
	onConfirm: () => void;
	onCancel: () => void;
}) {
	return (
		<div className="fixed inset-0 z-50 flex items-center justify-center px-4">
			<div
				className="absolute inset-0 bg-black/70 backdrop-blur-sm"
				onClick={onCancel}
			/>
			<div className="relative glass-card w-full max-w-sm p-8 z-10 text-center">
				<div className="w-16 h-16 mx-auto mb-4 rounded-full border border-fortify-danger/30 bg-fortify-danger/10 flex items-center justify-center">
					<svg
						className="w-8 h-8 text-fortify-danger"
						fill="none"
						viewBox="0 0 24 24"
						stroke="currentColor"
						strokeWidth={1.5}>
						<path
							strokeLinecap="round"
							strokeLinejoin="round"
							d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9"
						/>
					</svg>
				</div>
				<h3 className="font-display text-2xl font-bold text-fortify-text mb-2">
					Logout?
				</h3>
				<p className="font-body text-sm text-fortify-muted mb-8">
					Are you sure you want to logout? You'll need to sign in again to
					access your dashboard.
				</p>
				<div className="flex gap-3">
					<button
						onClick={onCancel}
						className="flex-1 px-6 py-2.5 text-sm rounded-lg border border-fortify-border text-fortify-muted hover:text-fortify-text hover:border-fortify-accent/30 transition-all font-mono">
						Cancel
					</button>
					<button
						onClick={onConfirm}
						className="flex-1 px-6 py-2.5 text-sm rounded-lg bg-fortify-danger/20 border border-fortify-danger/30 text-fortify-danger hover:bg-fortify-danger/30 transition-all font-mono font-semibold">
						Yes, Logout
					</button>
				</div>
			</div>
		</div>
	);
}

// ─── Main Dashboard ───────────────────────────────────────
export default function DashboardPage() {
	const PAGE_SIZE = 12;
	const SKELETON_CARD_COUNT = 6;
	const router = useRouter();
	const containerRef = useRef<HTMLDivElement>(null);
	const [user, setUser] = useState<UserSession | null>(null);
	const [images, setImages] = useState<UploadedImage[]>([]);
	const [loading, setLoading] = useState(true);
	const [isFetchingImages, setIsFetchingImages] = useState(false);
	const [hasLoadedImages, setHasLoadedImages] = useState(false);
	const [searchQuery, setSearchQuery] = useState("");
	const [debouncedSearch, setDebouncedSearch] = useState("");
	const [filterStatus, setFilterStatus] = useState<FilterStatus>("all");
	const [sortBy, setSortBy] = useState<SortOption>("newest");
	const [showLogoutModal, setShowLogoutModal] = useState(false);
	const [pagination, setPagination] = useState<PaginationMeta>({
		page: 1,
		pageSize: PAGE_SIZE,
		total: 0,
		totalPages: 1,
		hasPreviousPage: false,
		hasNextPage: false,
	});
	const [stats, setStats] = useState<UploadStats>({
		total: 0,
		authentic: 0,
		flagged: 0,
		pending: 0,
	});
	const [deletingId, setDeletingId] = useState<string | null>(null);
	const [animKey, setAnimKey] = useState(0);
	const [showFeedback, setShowFeedback] = useState(false);

	const fetchUploads = useCallback(
		async (page: number) => {
			setIsFetchingImages(true);
			try {
				const params = new URLSearchParams({
					page: String(page),
					pageSize: String(PAGE_SIZE),
					search: debouncedSearch,
					status: filterStatus,
					sort: sortBy,
				});
				const data = await fetchUploadsOnce(params.toString());
				setUser(data.user);
				setImages(data.images || []);
				const nextPagination = data.pagination;
				if (nextPagination) {
					if (nextPagination.page > nextPagination.totalPages) {
						setPagination((prev) => ({
							...prev,
							page: nextPagination.totalPages,
						}));
						return;
					}
					setPagination(nextPagination);
				}
			} catch (error) {
				if ((error as { status?: number }).status === 401) {
					router.push("/login");
					return;
				}
				toast.error("Failed to load scans");
			} finally {
				setLoading(false);
				setIsFetchingImages(false);
				setHasLoadedImages(true);
			}
		},
		[PAGE_SIZE, debouncedSearch, filterStatus, sortBy, router],
	);

	const fetchStats = useCallback(async () => {
		try {
			const data = await fetchUploadStatsOnce();
			setStats(data.stats);
		} catch (error) {
			if ((error as { status?: number }).status === 401) {
				router.push("/login");
				return;
			}
			toast.error("Failed to load scan stats");
		}
	}, [router]);

	useEffect(() => {
		const timer = setTimeout(() => {
			setDebouncedSearch(searchQuery.trim());
		}, 300);
		return () => clearTimeout(timer);
	}, [searchQuery]);

	useEffect(() => {
		fetchUploads(pagination.page);
	}, [pagination.page, debouncedSearch, filterStatus, sortBy, fetchUploads]);

	useEffect(() => {
		if (!user) return;
		fetchStats();
	}, [user, fetchStats]);

	useEffect(() => {
		if (loading) return;
		const ctx = gsap.context(() => {
			gsap.fromTo(
				".dash-static",
				{ y: 30, opacity: 0 },
				{
					y: 0,
					opacity: 1,
					duration: 0.6,
					stagger: 0.1,
					ease: "power3.out",
				},
			);
		}, containerRef);
		return () => ctx.revert();
	}, [loading]);

	useEffect(() => {
		setAnimKey((k) => k + 1);
	}, [images]);

	const handleDelete = async (imageId: string, e: React.MouseEvent) => {
		e.preventDefault();
		e.stopPropagation();
		if (deletingId) return;
		setDeletingId(imageId);
		try {
			const res = await fetch(`/api/uploads/${imageId}`, {
				method: "DELETE",
			});
			if (!res.ok) {
				const data = await res.json();
				toast.error(data.error || "Failed to delete");
				return;
			}
			const card = document.getElementById(`card-${imageId}`);
			if (card) {
				gsap.to(card, {
					scale: 0.9,
					opacity: 0,
					duration: 0.3,
					ease: "power2.in",
					onComplete: () => {
						const nextPage =
							images.length === 1 && pagination.page > 1
								? pagination.page - 1
								: pagination.page;
						void fetchStats();
						if (nextPage !== pagination.page)
							setPagination((prev) => ({ ...prev, page: nextPage }));
						else {
							void fetchUploads(nextPage);
						}
					},
				});
			} else {
				const nextPage =
					images.length === 1 && pagination.page > 1
						? pagination.page - 1
						: pagination.page;
				await fetchStats();
				if (nextPage !== pagination.page)
					setPagination((prev) => ({ ...prev, page: nextPage }));
				else {
					await fetchUploads(nextPage);
				}
			}
			toast.success("Scan deleted");
		} catch {
			toast.error("Delete failed");
		} finally {
			setDeletingId(null);
		}
	};

	const handleLogout = async () => {
		try {
			await fetch("/api/auth/logout", { method: "POST" });
			toast.success("Logged out successfully");
			router.push("/");
		} catch {
			toast.error("Logout failed");
		}
	};

	const formatSize = (bytes: number) => {
		if (bytes < 1024) return `${bytes} B`;
		if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
		return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
	};

	const timeAgo = (dateStr: string) => {
		const diff = Date.now() - new Date(dateStr).getTime();
		const mins = Math.floor(diff / 60000);
		if (mins < 1) return "Just now";
		if (mins < 60) return `${mins}m ago`;
		const hours = Math.floor(mins / 60);
		if (hours < 24) return `${hours}h ago`;
		const days = Math.floor(hours / 24);
		if (days < 7) return `${days}d ago`;
		return new Date(dateStr).toLocaleDateString("en-US", {
			month: "short",
			day: "numeric",
			year: "numeric",
		});
	};
	const showCardSkeletons = loading || !hasLoadedImages || isFetchingImages;

	return (
		<div ref={containerRef} className="min-h-screen bg-fortify-bg relative">
			<div className="absolute inset-0 grid-bg opacity-50" />
			<style jsx>{`
				@keyframes cardFadeIn {
					from {
						opacity: 0;
						transform: translateY(16px) scale(0.97);
					}
					to {
						opacity: 1;
						transform: translateY(0) scale(1);
					}
				}
				.card-animate {
					animation: cardFadeIn 0.35s ease-out both;
				}
			`}</style>

			{showFeedback && (
				<FeedbackModal onClose={() => setShowFeedback(false)} />
			)}

			{showLogoutModal && (
				<LogoutConfirmModal
					onConfirm={handleLogout}
					onCancel={() => setShowLogoutModal(false)}
				/>
			)}

			{/* Nav */}
			<nav className="relative z-20 border-b border-fortify-border bg-fortify-surface/80 backdrop-blur-xl">
				<div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
					<Link href="/dashboard" className="flex items-center gap-3">
						<h1 className="font-display text-lg font-bold tracking-wider">
							<span className="text-fortify-text">FORTIFY</span>
							<span className="text-gradient">AI</span>
						</h1>
						<span className="hidden sm:inline-flex px-2 py-0.5 rounded text-[10px] font-mono bg-fortify-accent/10 text-fortify-accent border border-fortify-accent/20">
							DASHBOARD
						</span>
					</Link>
					<div className="flex items-center gap-3">
						<button
							onClick={() => setShowFeedback(true)}
							className="hidden sm:flex items-center gap-2 font-mono text-xs text-fortify-muted hover:text-fortify-accent transition-colors border border-fortify-border hover:border-fortify-accent/40 px-4 py-2 rounded-lg">
							<svg
								className="w-3.5 h-3.5"
								fill="none"
								viewBox="0 0 24 24"
								stroke="currentColor"
								strokeWidth={2}>
								<path
									strokeLinecap="round"
									strokeLinejoin="round"
									d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"
								/>
							</svg>
							Feedback
						</button>
						<Link
							href="/upload"
							className="btn-glow !py-2 !px-5 !text-xs">
							<span className="flex items-center gap-2">
								<svg
									className="w-3.5 h-3.5"
									viewBox="0 0 24 24"
									fill="none"
									stroke="currentColor"
									strokeWidth="2">
									<path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M17 8l-5-5-5 5M12 3v12" />
								</svg>
								New Scan
							</span>
						</Link>
						<div className="flex items-center gap-3 pl-4 border-l border-fortify-border">
							<div className="w-8 h-8 rounded-full bg-gradient-to-br from-fortify-accent to-fortify-success flex items-center justify-center text-fortify-bg font-display text-xs font-bold">
								{user?.name?.charAt(0).toUpperCase() || "F"}
							</div>
							<button
								onClick={() => setShowLogoutModal(true)}
								className="text-fortify-muted hover:text-fortify-danger transition-colors"
								title="Logout">
								<svg
									className="w-4 h-4"
									viewBox="0 0 24 24"
									fill="none"
									stroke="currentColor"
									strokeWidth="2">
									<path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9" />
								</svg>
							</button>
						</div>
					</div>
				</div>
			</nav>

			<main className="relative z-10 max-w-7xl mx-auto px-6 py-8">
				{/* Welcome */}
				<div className="dash-static mb-8">
					<h2 className="font-display text-2xl sm:text-3xl font-bold text-fortify-text tracking-tight">
						{user ? (
							<>
								Welcome back,{" "}
								<span className="text-gradient">
									{user.name.split(" ")[0]}
								</span>
							</>
						) : (
							<>
								Welcome to your{" "}
								<span className="text-gradient">Dashboard</span>
							</>
						)}
					</h2>
					<p className="font-body text-sm text-fortify-muted mt-1">
						Your image forensics dashboard — monitor, upload, and analyze.
					</p>
				</div>

				{/* Stats */}
				<div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
					{[
						{
							label: "Total Scans",
							value: stats.total,
							color: "text-fortify-accent",
							icon: "M3 7V5a2 2 0 012-2h2M17 3h2a2 2 0 012 2v2M21 17v2a2 2 0 01-2 2h-2M7 21H5a2 2 0 01-2-2v-2",
						},
						{
							label: "Authentic",
							value: stats.authentic,
							color: "text-fortify-success",
							icon: "M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z",
						},
						{
							label: "Flagged",
							value: stats.flagged,
							color: "text-fortify-danger",
							icon: "M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z",
						},
						{
							label: "Pending",
							value: stats.pending,
							color: "text-fortify-warning",
							icon: "M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z",
						},
					].map((stat, i) => (
						<div
							key={i}
							className="dash-static glass-card p-5 group hover:border-fortify-accent/30 transition-all duration-300">
							<div className="flex items-center justify-between mb-2">
								<p className="font-mono text-xs text-fortify-muted uppercase tracking-wider">
									{stat.label}
								</p>
								<svg
									className="w-4 h-4 text-fortify-muted/40 group-hover:text-fortify-accent/40 transition-colors"
									viewBox="0 0 24 24"
									fill="none"
									stroke="currentColor"
									strokeWidth="1.5">
									<path d={stat.icon} />
								</svg>
							</div>
							<p
								className={`font-display text-3xl font-bold ${stat.color}`}>
								{stat.value}
							</p>
						</div>
					))}
				</div>

				{/* Search & Filter */}
				<div className="dash-static mb-6">
					<div className="glass-card p-4">
						<div className="flex flex-col sm:flex-row gap-3">
							<div className="relative flex-1">
								<svg
									className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-fortify-muted"
									viewBox="0 0 24 24"
									fill="none"
									stroke="currentColor"
									strokeWidth="2">
									<circle cx="11" cy="11" r="8" />
									<path d="M21 21l-4.35-4.35" />
								</svg>
								<input
									type="text"
									value={searchQuery}
									onChange={(e) => {
										setSearchQuery(e.target.value);
										setPagination((prev) => ({ ...prev, page: 1 }));
									}}
									placeholder="Search by filename or status..."
									className="input-field !pl-10 !py-2.5 !text-sm"
								/>
								{searchQuery && (
									<button
										onClick={() => {
											setSearchQuery("");
											setPagination((prev) => ({
												...prev,
												page: 1,
											}));
										}}
										className="absolute right-3 top-1/2 -translate-y-1/2 text-fortify-muted hover:text-fortify-text transition-colors">
										<svg
											className="w-4 h-4"
											viewBox="0 0 24 24"
											fill="none"
											stroke="currentColor"
											strokeWidth="2">
											<path d="M18 6L6 18M6 6l12 12" />
										</svg>
									</button>
								)}
							</div>
							<div className="flex gap-2">
								{(
									[
										"all",
										"authentic",
										"flagged",
										"pending",
									] as FilterStatus[]
								).map((status) => (
									<button
										key={status}
										onClick={() => {
											setFilterStatus(status);
											setPagination((prev) => ({
												...prev,
												page: 1,
											}));
										}}
										className={`px-3 py-2 rounded-lg font-mono text-xs uppercase tracking-wider transition-all duration-200 ${filterStatus === status ? "bg-fortify-accent/15 text-fortify-accent border border-fortify-accent/30" : "bg-fortify-bg border border-fortify-border text-fortify-muted hover:border-fortify-accent/20 hover:text-fortify-text"}`}>
										{status}
									</button>
								))}
							</div>
							<select
								value={sortBy}
								onChange={(e) => {
									setSortBy(e.target.value as SortOption);
									setPagination((prev) => ({ ...prev, page: 1 }));
								}}
								className="input-field !py-2.5 !text-sm !w-auto min-w-[140px] cursor-pointer">
								<option value="newest">Newest First</option>
								<option value="oldest">Oldest First</option>
								<option value="score-high">Score: High → Low</option>
								<option value="score-low">Score: Low → High</option>
							</select>
						</div>
					</div>
				</div>

				{/* Results count */}
				<div className="dash-static flex items-center justify-between mb-4">
					<div className="flex items-center gap-3">
						<h3 className="font-display text-sm uppercase tracking-wider text-fortify-text">
							Recent Analyses
						</h3>
						<span className="px-2 py-0.5 rounded text-[10px] font-mono bg-fortify-card text-fortify-muted border border-fortify-border">
							{showCardSkeletons
								? "Loading scans..."
								: `${images.length} shown of ${pagination.total}`}
						</span>
					</div>
					<Link
						href="/upload"
						className="font-mono text-xs text-fortify-accent hover:underline">
						+ Upload New
					</Link>
				</div>

				{/* Cards */}
				{showCardSkeletons ? (
					<SkeletonTheme
						baseColor="rgba(22, 30, 43, 0.95)"
						highlightColor="rgba(33, 47, 69, 0.95)">
						<div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
							{Array.from({ length: SKELETON_CARD_COUNT }).map(
								(_, index) => (
									<DashboardCardSkeleton key={index} />
								),
							)}
						</div>
					</SkeletonTheme>
				) : images.length === 0 ? (
					<div className="glass-card p-12 text-center">
						<div className="w-16 h-16 mx-auto mb-4 rounded-full border border-fortify-border bg-fortify-card flex items-center justify-center">
							{stats.total === 0 ? (
								<svg
									className="w-8 h-8 text-fortify-muted"
									viewBox="0 0 24 24"
									fill="none"
									stroke="currentColor"
									strokeWidth="1.5">
									<rect x="3" y="3" width="18" height="18" rx="2" />
									<circle cx="8.5" cy="8.5" r="1.5" />
									<path d="M21 15l-5-5L5 21" />
								</svg>
							) : (
								<svg
									className="w-8 h-8 text-fortify-muted"
									viewBox="0 0 24 24"
									fill="none"
									stroke="currentColor"
									strokeWidth="1.5">
									<circle cx="11" cy="11" r="8" />
									<path d="M21 21l-4.35-4.35" />
								</svg>
							)}
						</div>
						<p className="font-body text-fortify-muted mb-2">
							{stats.total === 0
								? "No images analyzed yet"
								: "No results match your filters"}
						</p>
						{stats.total === 0 ? (
							<Link
								href="/upload"
								className="btn-glow !py-2 !px-6 !text-xs inline-flex mt-2">
								Start Your First Scan
							</Link>
						) : (
							<button
								onClick={() => {
									setSearchQuery("");
									setFilterStatus("all");
									setSortBy("newest");
									setPagination((prev) => ({ ...prev, page: 1 }));
								}}
								className="btn-ghost !py-2 !px-5 !text-xs inline-flex mt-2">
								Clear Filters
							</button>
						)}
					</div>
				) : (
					<div
						key={animKey}
						className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
						{images.map((image, index) => (
							<Link
								key={image.id}
								href={`/dashboard/${image.id}`}
								id={`card-${image.id}`}
								className="card-animate glass-card overflow-hidden group cursor-pointer hover:border-fortify-accent/30 transition-colors duration-300"
								style={{ animationDelay: `${index * 40}ms` }}>
								<div className="relative h-40 bg-fortify-bg overflow-hidden">
									<img
										src={image.url}
										alt={image.filename}
										className="w-full h-full object-cover opacity-70 group-hover:opacity-100 group-hover:scale-105 transition-all duration-500"
									/>
									{image.result && (
										<div
											className={`absolute top-3 right-3 px-2.5 py-1 rounded text-[10px] font-mono font-bold uppercase tracking-wider ${isAuthenticPrediction(image.result.label) ? "bg-fortify-success/20 text-fortify-success border border-fortify-success/30" : "bg-fortify-danger/20 text-fortify-danger border border-fortify-danger/30"}`}>
											{isAuthenticPrediction(image.result.label)
												? "✓ Authentic"
												: "⚠ Flagged"}
										</div>
									)}
									{!image.result && (
										<div className="absolute top-3 right-3 px-2.5 py-1 rounded text-[10px] font-mono font-bold uppercase tracking-wider bg-fortify-warning/20 text-fortify-warning border border-fortify-warning/30">
											⏳ Pending
										</div>
									)}
									<button
										onClick={(e) => handleDelete(image.id, e)}
										disabled={deletingId === image.id}
										className="absolute top-3 left-3 w-7 h-7 rounded-lg bg-fortify-bg/80 border border-fortify-border flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all duration-200 hover:bg-fortify-danger/20 hover:border-fortify-danger/40 hover:text-fortify-danger text-fortify-muted"
										title="Delete scan">
										{deletingId === image.id ? (
											<div className="w-3 h-3 border border-fortify-danger border-t-transparent rounded-full animate-spin" />
										) : (
											<svg
												className="w-3.5 h-3.5"
												viewBox="0 0 24 24"
												fill="none"
												stroke="currentColor"
												strokeWidth="2">
												<path d="M3 6h18M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2" />
											</svg>
										)}
									</button>
									<div className="absolute inset-0 bg-fortify-bg/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all duration-300">
										<span className="px-3 py-1.5 rounded-lg bg-fortify-accent/20 border border-fortify-accent/30 font-mono text-xs text-fortify-accent flex items-center gap-1.5">
											<svg
												className="w-3 h-3"
												viewBox="0 0 24 24"
												fill="none"
												stroke="currentColor"
												strokeWidth="2">
												<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
												<circle cx="12" cy="12" r="3" />
											</svg>
											View Details
										</span>
									</div>
								</div>
								<div className="p-4">
									<p className="font-body text-sm text-fortify-text truncate max-w-[180px] mb-1">
										{image.filename}
									</p>
									<div className="flex items-center gap-2 mb-3">
										<p className="font-mono text-xs text-fortify-muted">
											{timeAgo(image.createdAt)}
										</p>
										<span className="text-fortify-border">•</span>
										<p className="font-mono text-xs text-fortify-muted">
											{formatSize(image.size || 0)}
										</p>
									</div>
								</div>
							</Link>
						))}
					</div>
				)}

				<div className="dash-static mt-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
					<p className="font-mono text-xs text-fortify-muted">
						{showCardSkeletons
							? "Loading dashboard cards..."
							: `Page ${pagination.page} of ${pagination.totalPages} ${isFetchingImages ? "• Loading..." : ""}`}
					</p>
					<div className="flex items-center gap-2">
						<button
							type="button"
							onClick={() =>
								setPagination((prev) => ({
									...prev,
									page: Math.max(1, prev.page - 1),
								}))
							}
							disabled={!pagination.hasPreviousPage || isFetchingImages}
							className={`px-4 py-2 rounded-lg font-mono text-xs border transition-all duration-200 ${!pagination.hasPreviousPage || isFetchingImages ? "opacity-40 cursor-not-allowed border-fortify-border text-fortify-muted" : "bg-fortify-bg border-fortify-border text-fortify-muted hover:border-fortify-accent/20 hover:text-fortify-text"}`}>
							Previous
						</button>
						<button
							type="button"
							onClick={() =>
								setPagination((prev) => ({
									...prev,
									page: Math.min(prev.totalPages, prev.page + 1),
								}))
							}
							disabled={!pagination.hasNextPage || isFetchingImages}
							className={`px-4 py-2 rounded-lg font-mono text-xs border transition-all duration-200 ${!pagination.hasNextPage || isFetchingImages ? "opacity-40 cursor-not-allowed border-fortify-border text-fortify-muted" : "bg-fortify-bg border-fortify-border text-fortify-muted hover:border-fortify-accent/20 hover:text-fortify-text"}`}>
							Next
						</button>
					</div>
				</div>

				{/* Feedback Banner */}
				<div className="mt-12 glass-card p-6 flex flex-col sm:flex-row items-center justify-between gap-4 border-fortify-accent/20">
					<div>
						<h4 className="font-display text-sm font-bold text-fortify-text mb-1">
							Help us improve FortifyAI 💬
						</h4>
						<p className="font-body text-xs text-fortify-muted">
							Share your experience — it only takes 2 minutes.
						</p>
					</div>
					<button
						onClick={() => setShowFeedback(true)}
						className="btn-glow !py-2.5 !px-6 !text-xs whitespace-nowrap flex-shrink-0">
						Give Feedback →
					</button>
				</div>
			</main>
		</div>
	);
}
