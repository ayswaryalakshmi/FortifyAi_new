// app/(auth)/login/page.tsx
// Login page — credentials + OTP trigger with GSAP animations

"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { toast } from "react-toastify";
import gsap from "gsap";
import Link from "next/link";
import { validationRules } from "@/lib/validation";

interface LoginForm {
	email: string;
	password: string;
}

export default function LoginPage() {
	const router = useRouter();
	const containerRef = useRef<HTMLDivElement>(null);
	const cardRef = useRef<HTMLDivElement>(null);
	const [isLoading, setIsLoading] = useState(false);

	const {
		register,
		handleSubmit,
		formState: { errors },
	} = useForm<LoginForm>();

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
		}, containerRef);
		return () => ctx.revert();
	}, []);

	// ─── Submit handler ───────────────────────────────
	const onSubmit = async (data: LoginForm) => {
		setIsLoading(true);
		try {
			const res = await fetch("/api/auth/login", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(data),
			});
			const json = await res.json();

			if (!res.ok) {
				toast.error(json.error || "Login failed");
				return;
			}

			toast.success("OTP sent to your email!");

			// Store userId and email for OTP verification
			sessionStorage.setItem(
				"fortifyai_otp_context",
				JSON.stringify({ userId: json.userId, email: json.email }),
			);

			// Animate transition
			gsap.to(cardRef.current, {
				y: -30,
				opacity: 0,
				scale: 0.97,
				duration: 0.5,
				ease: "power3.inOut",
				onComplete: () => router.push("/verify-otp"),
			});
		} catch {
			toast.error("Network error. Please try again.");
		} finally {
			setIsLoading(false);
		}
	};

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
				{/* Scan line */}
				<div className="scan-line" />

				{/* Logo */}
				<div className="text-center mb-8">
					<Link href="/" className="inline-block">
						<h1 className="font-display text-2xl font-bold tracking-wider">
							<span className="text-fortify-text">FORTIFY</span>
							<span className="text-gradient">AI</span>
						</h1>
					</Link>
					<p className="font-body text-sm text-fortify-muted mt-2">
						Authenticate to continue
					</p>
				</div>

				{/* Security icon */}
				<div className="flex justify-center mb-6">
					<div className="w-16 h-16 rounded-full border border-fortify-accent/20 bg-fortify-accent/5 flex items-center justify-center">
						<svg
							className="w-8 h-8 text-fortify-accent"
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							strokeWidth="1.5">
							<rect x="3" y="11" width="18" height="11" rx="2" />
							<path d="M7 11V7a5 5 0 0110 0v4" />
							<circle cx="12" cy="16" r="1" />
						</svg>
					</div>
				</div>

				{/* Form */}
				<form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
					{/* Email */}
					<div>
						<label className="block font-mono text-xs text-fortify-muted uppercase tracking-wider mb-2">
							Email Address
						</label>
						<input
							{...register("email", validationRules.email)}
							type="email"
							className="input-field"
							placeholder="john@example.com"
							autoComplete="email"
						/>
						{errors.email && (
							<p className="text-fortify-danger text-xs mt-1.5 font-body">
								{errors.email.message}
							</p>
						)}
					</div>

					{/* Password */}
					<div>
						<label className="block font-mono text-xs text-fortify-muted uppercase tracking-wider mb-2">
							Password
						</label>
						<input
							{...register("password", {
								required: "Password is required",
							})}
							type="password"
							className="input-field"
							placeholder="••••••••••"
							autoComplete="current-password"
						/>
						{errors.password && (
							<p className="text-fortify-danger text-xs mt-1.5 font-body">
								{errors.password.message}
							</p>
						)}
					</div>

					{/* Submit */}
					<button
						type="submit"
						disabled={isLoading}
						className="btn-glow w-full mt-2 flex items-center justify-center gap-2">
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
								Authenticating...
							</>
						) : (
							<>
								<svg
									className="w-4 h-4"
									viewBox="0 0 24 24"
									fill="none"
									stroke="currentColor"
									strokeWidth="2">
									<path d="M12 2L3 7v5c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V7l-9-5z" />
								</svg>
								Sign In Securely
							</>
						)}
					</button>
				</form>

				{/* Signup link */}
				<p className="text-center text-sm text-fortify-muted mt-6 font-body">
					Don&apos;t have an account?{" "}
					<Link
						href="/signup"
						className="text-fortify-accent hover:underline transition-colors">
						Create one
					</Link>
				</p>
			</div>
		</div>
	);
}
