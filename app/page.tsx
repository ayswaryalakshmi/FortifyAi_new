// app/page.tsx
// Landing page — premium first impression with GSAP animations

"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import gsap from "gsap";

// ─── Shield Icon SVG ─────────────────────────────────────
function ShieldIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M12 2L3 7v5c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V7l-9-5z" />
      <path d="M9 12l2 2 4-4" />
    </svg>
  );
}

// ─── Scan Icon SVG ────────────────────────────────────────
function ScanIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M3 7V5a2 2 0 012-2h2M17 3h2a2 2 0 012 2v2M21 17v2a2 2 0 01-2 2h-2M7 21H5a2 2 0 01-2-2v-2" />
      <circle cx="12" cy="12" r="3" />
      <path d="M12 8v1M12 15v1M8 12h1M15 12h1" />
    </svg>
  );
}

// ─── Brain/AI Icon SVG ────────────────────────────────────
function BrainIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M12 2a7 7 0 017 7c0 2.38-1.19 4.47-3 5.74V17a2 2 0 01-2 2h-4a2 2 0 01-2-2v-2.26C6.19 13.47 5 11.38 5 9a7 7 0 017-7z" />
      <path d="M9 21h6M10 17v4M14 17v4" />
    </svg>
  );
}

// ─── Floating Hex Element ─────────────────────────────────
function FloatingHex({ size, x, y, delay }: { size: number; x: string; y: string; delay: number }) {
  const ref = useRef<SVGSVGElement>(null);

  useEffect(() => {
    if (!ref.current) return;
    gsap.fromTo(
      ref.current,
      { y: 0, opacity: 0.15 },
      {
        y: -30,
        opacity: 0.4,
        duration: 4 + Math.random() * 3,
        repeat: -1,
        yoyo: true,
        ease: "sine.inOut",
        delay,
      }
    );
  }, [delay]);

  return (
    <svg
      ref={ref}
      className="absolute pointer-events-none"
      style={{ left: x, top: y, width: size, height: size }}
      viewBox="0 0 60 60"
    >
      <path
        d="M30 5L55 17.5V42.5L30 55L5 42.5V17.5L30 5Z"
        fill="none"
        stroke="rgba(0,229,255,0.15)"
        strokeWidth="0.5"
      />
    </svg>
  );
}

// ─── Feature Card ─────────────────────────────────────────
function FeatureCard({
  icon,
  title,
  desc,
  index,
}: {
  icon: React.ReactNode;
  title: string;
  desc: string;
  index: number;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ref.current) return;
    gsap.fromTo(
      ref.current,
      { y: 60, opacity: 0 },
      {
        y: 0,
        opacity: 1,
        duration: 0.8,
        delay: 1.8 + index * 0.2,
        ease: "power3.out",
      }
    );
  }, [index]);

  return (
    <div
      ref={ref}
      className="glass-card p-6 group cursor-default opacity-0"
      style={{ willChange: "transform, opacity" }}
    >
      <div className="w-12 h-12 rounded-lg bg-fortify-accent/10 border border-fortify-accent/20 flex items-center justify-center mb-4 group-hover:border-fortify-accent/50 group-hover:bg-fortify-accent/20 transition-all duration-500">
        {icon}
      </div>
      <h3 className="font-display text-sm uppercase tracking-wider text-fortify-text mb-2">
        {title}
      </h3>
      <p className="font-body text-sm text-fortify-muted leading-relaxed">
        {desc}
      </p>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════
// LANDING PAGE
// ═══════════════════════════════════════════════════════════
export default function LandingPage() {
  const router = useRouter();
  const containerRef = useRef<HTMLDivElement>(null);
  const heroRef = useRef<HTMLDivElement>(null);
  const badgeRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const subtitleRef = useRef<HTMLParagraphElement>(null);
  const ctaRef = useRef<HTMLButtonElement>(null);
  const scanLineRef = useRef<HTMLDivElement>(null);
  const [isTransitioning, setIsTransitioning] = useState(false);

  // ─── GSAP Entrance Animations ──────────────────────
  useEffect(() => {
    const ctx = gsap.context(() => {
      const tl = gsap.timeline({ defaults: { ease: "power4.out" } });

      // Scan line sweep
      tl.fromTo(
        scanLineRef.current,
        { y: "-100%", opacity: 0.8 },
        { y: "100vh", opacity: 0, duration: 1.5, ease: "power2.inOut" }
      );

      // Badge fade in
      tl.fromTo(
        badgeRef.current,
        { y: -20, opacity: 0, scale: 0.9 },
        { y: 0, opacity: 1, scale: 1, duration: 0.6 },
        "-=0.5"
      );

      // Title reveal — letter by letter
      tl.fromTo(
        titleRef.current,
        { y: 80, opacity: 0, clipPath: "inset(100% 0 0 0)" },
        { y: 0, opacity: 1, clipPath: "inset(0% 0 0 0)", duration: 1 },
        "-=0.3"
      );

      // Subtitle fade
      tl.fromTo(
        subtitleRef.current,
        { y: 30, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.7 },
        "-=0.4"
      );

      // CTA button
      tl.fromTo(
        ctaRef.current,
        { y: 20, opacity: 0, scale: 0.95 },
        { y: 0, opacity: 1, scale: 1, duration: 0.6 },
        "-=0.3"
      );
    }, containerRef);

    return () => ctx.revert();
  }, []);

  // ─── CTA Click — Animated Transition ───────────────
  const handleCTA = () => {
    if (isTransitioning) return;
    setIsTransitioning(true);

    const tl = gsap.timeline({
      onComplete: () => router.push("/signup"),
    });

    tl.to(heroRef.current, {
      scale: 0.95,
      opacity: 0,
      y: -40,
      duration: 0.6,
      ease: "power3.inOut",
    });

    tl.to(
      containerRef.current,
      {
        opacity: 0,
        duration: 0.3,
      },
      "-=0.2"
    );
  };

  return (
    <div
      ref={containerRef}
      className="relative min-h-screen flex flex-col items-center justify-center overflow-hidden"
    >
      {/* ─── Background Layers ─────────────────────── */}
      <div className="absolute inset-0 grid-bg" />
      <div className="absolute inset-0 hex-pattern opacity-30" />
      <div className="absolute inset-0 bg-radial-glow" />

      {/* Radial gradient spot */}
      <div className="absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] bg-fortify-accent/[0.03] rounded-full blur-[120px] pointer-events-none" />
      <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-[600px] h-[300px] bg-fortify-accent/[0.02] rounded-full blur-[80px] pointer-events-none" />

      {/* Scan line */}
      <div
        ref={scanLineRef}
        className="absolute left-0 right-0 h-[2px] z-50 pointer-events-none"
        style={{
          background:
            "linear-gradient(90deg, transparent, rgba(0,229,255,0.6), transparent)",
          boxShadow: "0 0 30px rgba(0,229,255,0.3)",
        }}
      />

      {/* Floating hexagons */}
      <FloatingHex size={80} x="10%" y="15%" delay={0} />
      <FloatingHex size={50} x="85%" y="20%" delay={1.2} />
      <FloatingHex size={60} x="5%" y="70%" delay={0.8} />
      <FloatingHex size={40} x="90%" y="65%" delay={2} />
      <FloatingHex size={70} x="70%" y="80%" delay={0.5} />
      <FloatingHex size={45} x="25%" y="85%" delay={1.5} />

      {/* ─── Hero Content ──────────────────────────── */}
      <div ref={heroRef} className="relative z-10 text-center px-6 max-w-4xl mx-auto">
        {/* Status Badge */}
        <div
          ref={badgeRef}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-fortify-accent/20 bg-fortify-accent/5 mb-8 opacity-0"
        >
          <span className="w-2 h-2 rounded-full bg-fortify-success animate-pulse" />
          <span className="font-mono text-xs text-fortify-accent tracking-wide">
            NEURAL ENGINE v2.4 — ACTIVE
          </span>
        </div>

        {/* Title */}
        <h1
          ref={titleRef}
          className="font-display text-5xl sm:text-6xl md:text-7xl lg:text-8xl font-black tracking-tight mb-6 opacity-0"
        >
          <span className="text-fortify-text">FORTIFY</span>
          <span className="text-gradient glow-text">AI</span>
        </h1>

        {/* Subtitle */}
        <p
          ref={subtitleRef}
          className="font-body text-lg sm:text-xl text-fortify-muted max-w-2xl mx-auto mb-10 leading-relaxed opacity-0"
        >
          Advanced neural analysis for detecting AI-generated imagery and digital
          forgeries.{" "}
          <span className="text-fortify-accent">
            Protect authenticity. Verify trust.
          </span>
        </p>

        {/* CTA Button */}
        <button
          ref={ctaRef}
          onClick={handleCTA}
          disabled={isTransitioning}
          className="btn-glow text-base opacity-0"
        >
          <span className="relative z-10 flex items-center gap-3">
            <ShieldIcon className="w-5 h-5" />
            Continue to FortifyAI
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M5 12h14M12 5l7 7-7 7" />
            </svg>
          </span>
        </button>

        {/* Trust indicators */}
        <div className="flex items-center justify-center gap-8 mt-12 opacity-50">
          <div className="flex items-center gap-2 text-xs font-mono text-fortify-muted">
            <div className="w-1.5 h-1.5 rounded-full bg-fortify-success" />
            AES-256 Encrypted
          </div>
          <div className="flex items-center gap-2 text-xs font-mono text-fortify-muted">
            <div className="w-1.5 h-1.5 rounded-full bg-fortify-success" />
            Zero-Knowledge Proof
          </div>
          <div className="flex items-center gap-2 text-xs font-mono text-fortify-muted">
            <div className="w-1.5 h-1.5 rounded-full bg-fortify-success" />
            SOC 2 Compliant
          </div>
        </div>
      </div>

      {/* ─── Feature Cards ─────────────────────────── */}
      <div className="relative z-10 grid grid-cols-1 md:grid-cols-3 gap-4 max-w-4xl mx-auto mt-20 px-6 pb-20">
        <FeatureCard
          icon={<ScanIcon className="w-6 h-6 text-fortify-accent" />}
          title="Deep Pixel Analysis"
          desc="Multi-layer forensic scanning detects subtle compression artifacts, noise inconsistencies, and manipulation traces."
          index={0}
        />
        <FeatureCard
          icon={<BrainIcon className="w-6 h-6 text-fortify-accent" />}
          title="Neural Detection"
          desc="Proprietary transformer architecture trained on millions of authentic and forged images for unmatched accuracy."
          index={1}
        />
        <FeatureCard
          icon={<ShieldIcon className="w-6 h-6 text-fortify-accent" />}
          title="Trust Verification"
          desc="Generate verifiable authenticity certificates for images. Protect your content integrity at scale."
          index={2}
        />
      </div>

      {/* ─── Bottom Gradient Fade ──────────────────── */}
      <div className="absolute bottom-0 left-0 right-0 h-40 bg-gradient-to-t from-fortify-bg to-transparent pointer-events-none" />
    </div>
  );
}
