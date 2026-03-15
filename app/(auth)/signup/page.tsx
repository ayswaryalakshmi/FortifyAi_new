// app/(auth)/signup/page.tsx
// Signup page — premium registration form with GSAP animations

"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { toast } from "react-toastify";
import gsap from "gsap";
import Link from "next/link";
import { validationRules } from "@/lib/validation";

interface SignupForm {
	name: string;
	email: string;
	password: string;
}

export default function SignupPage() {
	const router = useRouter();
	const containerRef = useRef<HTMLDivElement>(null);
	const cardRef = useRef<HTMLDivElement>(null);
	const [isLoading, setIsLoading] = useState(false);

	const {
		register,
		handleSubmit,
		watch,
		formState: { errors },
	} = useForm<SignupForm>();

	const password = watch("password", "");

	// ─── Password strength indicators ─────────────────
	const checks = {
		length: password.length >= 8,
		upper: /[A-Z]/.test(password),
		lower: /[a-z]/.test(password),
		number: /[0-9]/.test(password),
		special: /[!@#$%^&*(),.?":{}|<>]/.test(password),
	};

	const strength = Object.values(checks).filter(Boolean).length;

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
	const onSubmit = async (data: SignupForm) => {
		setIsLoading(true);
		try {
			const res = await fetch("/api/auth/signup", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(data),
			});
			const json = await res.json();

			if (!res.ok) {
				toast.error(json.error || "Signup failed");
				return;
			}

			toast.success("Account created! Redirecting to login...");

			// Animate out
			gsap.to(cardRef.current, {
				y: -30,
				opacity: 0,
				scale: 0.97,
				duration: 0.5,
				ease: "power3.inOut",
				onComplete: () => router.push("/login"),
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
				{/* Logo */}
				<div className="text-center mb-8">
					<Link href="/" className="inline-block">
						<h1 className="font-display text-2xl font-bold tracking-wider">
							<span className="text-fortify-text">FORTIFY</span>
							<span className="text-gradient">AI</span>
						</h1>
					</Link>
					<p className="font-body text-sm text-fortify-muted mt-2">
						Create your secure account
					</p>
				</div>

				{/* Form */}
				<form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
					{/* Name */}
					<div>
						<label className="block font-mono text-xs text-fortify-muted uppercase tracking-wider mb-2">
							Full Name
						</label>
						<input
							{...register("name", validationRules.name)}
							type="text"
							className="input-field"
							placeholder="John Doe"
							autoComplete="name"
						/>
						{errors.name && (
							<p className="text-fortify-danger text-xs mt-1.5 font-body">
								{errors.name.message}
							</p>
						)}
					</div>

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
							{...register("password", validationRules.password)}
							type="password"
							className="input-field"
							placeholder="••••••••••"
							autoComplete="new-password"
						/>
						{errors.password && (
							<p className="text-fortify-danger text-xs mt-1.5 font-body">
								{typeof errors.password.message === "string"
									? errors.password.message
									: "Invalid password"}
							</p>
						)}

						{/* Strength meter */}
						{password.length > 0 && (
							<div className="mt-3 space-y-2">
								<div className="flex gap-1">
									{[1, 2, 3, 4, 5].map((level) => (
										<div
											key={level}
											className="h-1 flex-1 rounded-full transition-all duration-300"
											style={{
												background:
													strength >= level
														? strength <= 2
															? "#ff3366"
															: strength <= 4
																? "#ffaa00"
																: "#00ff88"
														: "#1a2332",
											}}
										/>
									))}
								</div>
								<div className="grid grid-cols-2 gap-1">
									{[
										{ key: "length", label: "8+ characters" },
										{ key: "upper", label: "Uppercase" },
										{ key: "lower", label: "Lowercase" },
										{ key: "number", label: "Number" },
										{ key: "special", label: "Special char" },
									].map(({ key, label }) => (
										<div
											key={key}
											className="flex items-center gap-1.5 text-xs font-mono">
											<div
												className={`w-1.5 h-1.5 rounded-full transition-colors ${
													checks[key as keyof typeof checks]
														? "bg-fortify-success"
														: "bg-fortify-border"
												}`}
											/>
											<span
												className={
													checks[key as keyof typeof checks]
														? "text-fortify-success"
														: "text-fortify-muted"
												}>
												{label}
											</span>
										</div>
									))}
								</div>
							</div>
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
								Creating Account...
							</>
						) : (
							"Create Account"
						)}
					</button>
				</form>

				{/* Login link */}
				<p className="text-center text-sm text-fortify-muted mt-6 font-body">
					Already have an account?{" "}
					<Link
						href="/login"
						className="text-fortify-accent hover:underline transition-colors">
						Sign in
					</Link>
				</p>
			</div>
		</div>
	);
}
