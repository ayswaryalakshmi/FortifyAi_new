// app/(auth)/verify-otp/page.tsx
// OTP Verification — premium segmented input with GSAP animations

"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { toast } from "react-toastify";
import gsap from "gsap";
import Link from "next/link";

const OTP_LENGTH = 6;

export default function VerifyOtpPage() {
	const router = useRouter();
	const containerRef = useRef<HTMLDivElement>(null);
	const cardRef = useRef<HTMLDivElement>(null);
	const inputRefs = useRef<(HTMLInputElement | null)[]>([]);
	const [otp, setOtp] = useState<string[]>(new Array(OTP_LENGTH).fill(""));
	const [isLoading, setIsLoading] = useState(false);
	const [otpContext, setOtpContext] = useState<{
		userId: string;
		email: string;
	} | null>(null);

	// ─── Load OTP context from sessionStorage ─────────
	useEffect(() => {
		const stored = sessionStorage.getItem("fortifyai_otp_context");
		if (stored) {
			setOtpContext(JSON.parse(stored));
		} else {
			router.push("/login");
		}
	}, [router]);

	// ─── GSAP entrance ────────────────────────────────
	useEffect(() => {
		const ctx = gsap.context(() => {
			gsap.fromTo(
				cardRef.current,
				{ y: 50, opacity: 0, scale: 0.97 },
				{
					y: 0,
					opacity: 1,
					scale: 1,
					duration: 0.8,
					ease: "power3.out",
					delay: 0.1,
				},
			);

			// Staggered input reveal
			gsap.fromTo(
				".otp-input",
				{ y: 20, opacity: 0, scale: 0.9 },
				{
					y: 0,
					opacity: 1,
					scale: 1,
					duration: 0.4,
					stagger: 0.08,
					ease: "back.out(1.7)",
					delay: 0.5,
				},
			);
		}, containerRef);
		return () => ctx.revert();
	}, []);

	// ─── Handle input change ──────────────────────────
	const handleChange = useCallback(
		(index: number, value: string) => {
			if (!/^\d*$/.test(value)) return; // digits only

			const newOtp = [...otp];
			newOtp[index] = value.slice(-1);
			setOtp(newOtp);

			// Animate the input
			if (value && inputRefs.current[index]) {
				gsap.fromTo(
					inputRefs.current[index],
					{ scale: 1.15, borderColor: "#00e5ff" },
					{ scale: 1, duration: 0.3, ease: "back.out(2)" },
				);
			}

			// Auto-focus next input
			if (value && index < OTP_LENGTH - 1) {
				inputRefs.current[index + 1]?.focus();
			}
		},
		[otp],
	);

	// ─── Handle keydown for backspace ─────────────────
	const handleKeyDown = useCallback(
		(index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
			if (e.key === "Backspace" && !otp[index] && index > 0) {
				inputRefs.current[index - 1]?.focus();
			}
		},
		[otp],
	);

	// ─── Handle paste ─────────────────────────────────
	const handlePaste = useCallback(
		(e: React.ClipboardEvent) => {
			e.preventDefault();
			const pasted = e.clipboardData
				.getData("text")
				.replace(/\D/g, "")
				.slice(0, OTP_LENGTH);
			if (!pasted) return;

			const newOtp = [...otp];
			for (let i = 0; i < pasted.length; i++) {
				newOtp[i] = pasted[i];
			}
			setOtp(newOtp);

			// Focus last filled or next empty
			const nextIndex = Math.min(pasted.length, OTP_LENGTH - 1);
			inputRefs.current[nextIndex]?.focus();
		},
		[otp],
	);

	// ─── Submit OTP ───────────────────────────────────
	const handleVerify = async () => {
		const code = otp.join("");
		if (code.length !== OTP_LENGTH) {
			toast.error("Please enter the complete 6-digit code");
			return;
		}
		if (!otpContext) {
			toast.error("Session expired. Please login again.");
			router.push("/login");
			return;
		}

		setIsLoading(true);
		try {
			const res = await fetch("/api/auth/verify-otp", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ userId: otpContext.userId, code }),
			});
			const json = await res.json();

			if (!res.ok) {
				toast.error(json.error || "Verification failed");

				// Shake animation on error
				gsap.to(".otp-input", {
					keyframes: [
						{ x: -8 },
						{ x: 8 },
						{ x: -6 },
						{ x: 6 },
						{ x: -3 },
						{ x: 3 },
						{ x: 0 },
					],
					duration: 0.5,
					ease: "power2.out",
				});

				setOtp(new Array(OTP_LENGTH).fill(""));
				inputRefs.current[0]?.focus();
				return;
			}

			toast.success("Authentication successful!");
			sessionStorage.removeItem("fortifyai_otp_context");

			// Success animation
			gsap.to(".otp-input", {
				borderColor: "#00ff88",
				boxShadow: "0 0 20px rgba(0,255,136,0.3)",
				stagger: 0.05,
				duration: 0.3,
			});

			gsap.to(cardRef.current, {
				y: -30,
				opacity: 0,
				scale: 0.97,
				duration: 0.5,
				delay: 0.8,
				ease: "power3.inOut",
				// onComplete: () => router.push("/dashboard"),
				onComplete: () => router.push(json.user.role === "admin" ? "/admin" : "/dashboard"),
			});
		} catch {
			toast.error("Network error. Please try again.");
		} finally {
			setIsLoading(false);
		}
	};

	// Auto-submit when all digits entered
	useEffect(() => {
		if (otp.every((d) => d !== "") && otp.join("").length === OTP_LENGTH) {
			handleVerify();
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [otp]);

	// ─── Mask email ───────────────────────────────────
	const maskedEmail = otpContext?.email
		? otpContext.email.replace(
				/^(.{2})(.*)(@.*)$/,
				(_m, a, b, c) => a + "•".repeat(b.length) + c,
			)
		: "your email";

	return (
		<div
			ref={containerRef}
			className="min-h-screen flex items-center justify-center px-4 py-12 relative">
			{/* Background */}
			<div className="absolute inset-0 grid-bg" />
			<div className="absolute inset-0 bg-radial-glow" />
			<div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-fortify-accent/[0.03] rounded-full blur-[100px] pointer-events-none" />

			{/* Card */}
			<div
				ref={cardRef}
				className="glass-card w-full max-w-md p-8 relative opacity-0">
				{/* Logo */}
				<div className="text-center mb-8">
					<Link href="/" className="inline-block">
						<h1 className="font-display text-2xl font-bold tracking-wider">
							<span className="text-fortify-text">FORTIFY</span>
							<span className="text-gradient">AI</span>
						</h1>
					</Link>
					<p className="font-body text-sm text-fortify-muted mt-2">
						Two-Factor Verification
					</p>
				</div>

				{/* Mail icon */}
				<div className="flex justify-center mb-6">
					<div className="w-16 h-16 rounded-full border border-fortify-accent/20 bg-fortify-accent/5 flex items-center justify-center animate-pulse-glow">
						<svg
							className="w-8 h-8 text-fortify-accent"
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							strokeWidth="1.5">
							<rect x="2" y="4" width="20" height="16" rx="2" />
							<path d="M22 4L12 13 2 4" />
						</svg>
					</div>
				</div>

				<p className="text-center text-sm text-fortify-muted mb-6 font-body">
					Enter the 6-digit code sent to{" "}
					<span className="text-fortify-accent font-mono text-xs">
						{maskedEmail}
					</span>
				</p>

				{/* OTP Input Grid */}
				<div
					className="flex justify-center gap-3 mb-8"
					onPaste={handlePaste}>
					{otp.map((digit, index) => (
						<input
							key={index}
							ref={(el) => {
								inputRefs.current[index] = el;
							}}
							type="text"
							inputMode="numeric"
							maxLength={1}
							value={digit}
							onChange={(e) => handleChange(index, e.target.value)}
							onKeyDown={(e) => handleKeyDown(index, e)}
							className="otp-input w-12 h-14 text-center text-xl font-mono font-bold rounded-lg border border-fortify-border bg-fortify-bg text-fortify-text outline-none transition-all duration-300 focus:border-fortify-accent focus:shadow-[0_0_0_3px_rgba(0,229,255,0.1)] opacity-0"
							autoFocus={index === 0}
						/>
					))}
				</div>

				{/* Verify button */}
				<button
					onClick={handleVerify}
					disabled={isLoading || otp.join("").length !== OTP_LENGTH}
					className="btn-glow w-full flex items-center justify-center gap-2">
					{isLoading ? (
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
							Verifying...
						</>
					) : (
						<>
							<svg
								className="w-4 h-4"
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								strokeWidth="2">
								<path d="M9 12l2 2 4-4" />
								<circle cx="12" cy="12" r="10" />
							</svg>
							Verify Code
						</>
					)}
				</button>

				{/* Resend hint */}
				<p className="text-center text-xs text-fortify-muted mt-6 font-body">
					Didn&apos;t receive the code? Check spam or{" "}
					<button
						onClick={() => router.push("/login")}
						className="text-fortify-accent hover:underline">
						try again
					</button>
				</p>
			</div>
		</div>
	);
}
