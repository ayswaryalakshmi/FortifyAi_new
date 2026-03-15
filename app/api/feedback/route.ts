// app/api/feedback/route.ts

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { verifyAdminFromRequest } from "@/lib/admin-auth";
import { transporter } from "@/lib/mailer";

// ─── Admin Email Template ─────────────────────────────
function adminEmailHTML(userName: string, userEmail: string, rating: number, accuracy: string, usability: string, feature: string, suggestion: string, recommend: boolean) {
  const stars = "★".repeat(rating) + "☆".repeat(5 - rating);
  return `
<!DOCTYPE html><html><head><meta charset="utf-8"></head>
<body style="margin:0;padding:0;background:#0a0f1a;font-family:monospace;">
<div style="max-width:600px;margin:0 auto;padding:32px 16px;">

  <div style="background:linear-gradient(135deg,#0d1117,#111827);border:1px solid #1e3a5f;border-radius:16px;padding:32px;margin-bottom:24px;text-align:center;">
    <h1 style="margin:0 0 4px;font-size:24px;letter-spacing:4px;color:#e2e8f0;">FORTIFY<span style="color:#00e5ff;">AI</span></h1>
    <p style="margin:0;color:#6b7f99;font-size:12px;letter-spacing:2px;">NEW FEEDBACK RECEIVED</p>
  </div>

  <div style="background:rgba(0,229,255,0.05);border:1px solid rgba(0,229,255,0.2);border-radius:12px;padding:16px 24px;margin-bottom:24px;">
    <p style="margin:0;color:#00e5ff;font-size:13px;font-weight:bold;">💬 New Feedback Submitted</p>
    <p style="margin:4px 0 0;color:#6b7f99;font-size:12px;">${userName} (${userEmail}) just submitted feedback.</p>
  </div>

  <div style="background:#0d1117;border:1px solid #1a2332;border-radius:12px;padding:24px;margin-bottom:16px;">
    <p style="margin:0 0 16px;color:#6b7f99;font-size:11px;letter-spacing:2px;text-transform:uppercase;">User Details</p>
    <table style="width:100%;border-collapse:collapse;">
      <tr><td style="padding:8px 0;color:#6b7f99;font-size:12px;width:140px;">Name</td><td style="padding:8px 0;color:#e2e8f0;font-size:13px;">${userName}</td></tr>
      <tr><td style="padding:8px 0;color:#6b7f99;font-size:12px;">Email</td><td style="padding:8px 0;color:#00e5ff;font-size:13px;">${userEmail}</td></tr>
    </table>
  </div>

  <div style="background:#0d1117;border:1px solid #1a2332;border-radius:12px;padding:24px;margin-bottom:16px;">
    <p style="margin:0 0 16px;color:#6b7f99;font-size:11px;letter-spacing:2px;text-transform:uppercase;">Feedback Details</p>
    <table style="width:100%;border-collapse:collapse;">
      <tr><td style="padding:8px 0;color:#6b7f99;font-size:12px;width:140px;">Rating</td><td style="padding:8px 0;color:#fbbf24;font-size:16px;">${stars} <span style="color:#e2e8f0;font-size:13px;">(${rating}/5)</span></td></tr>
      <tr><td style="padding:8px 0;color:#6b7f99;font-size:12px;">Accuracy</td><td style="padding:8px 0;color:#e2e8f0;font-size:13px;">${accuracy}</td></tr>
      <tr><td style="padding:8px 0;color:#6b7f99;font-size:12px;">Usability</td><td style="padding:8px 0;color:#e2e8f0;font-size:13px;">${usability}</td></tr>
      <tr><td style="padding:8px 0;color:#6b7f99;font-size:12px;">Top Feature</td><td style="padding:8px 0;color:#e2e8f0;font-size:13px;">${feature}</td></tr>
      <tr><td style="padding:8px 0;color:#6b7f99;font-size:12px;">Recommend</td><td style="padding:8px 0;font-size:13px;color:${recommend ? "#00ff88" : "#ff3366"};">${recommend ? "👍 Yes, would recommend" : "👎 Would not recommend"}</td></tr>
    </table>
  </div>

  <div style="background:#0d1117;border:1px solid #1a2332;border-radius:12px;padding:24px;margin-bottom:24px;">
    <p style="margin:0 0 12px;color:#6b7f99;font-size:11px;letter-spacing:2px;text-transform:uppercase;">Suggestion</p>
    <p style="margin:0;color:#e2e8f0;font-size:14px;line-height:1.6;background:#070b12;padding:16px;border-radius:8px;border-left:3px solid #00e5ff;">${suggestion}</p>
  </div>

  <div style="text-align:center;margin-bottom:24px;">
    <a href="${process.env.NEXT_PUBLIC_APP_URL}/admin" style="display:inline-block;background:linear-gradient(135deg,#00e5ff,#00b4cc);color:#0a0f1a;font-weight:bold;font-size:13px;padding:14px 32px;border-radius:8px;text-decoration:none;letter-spacing:1px;">VIEW IN ADMIN PANEL →</a>
  </div>

  <p style="text-align:center;color:#6b7f99;font-size:11px;margin:0;">FortifyAI Admin Notification • ${new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}</p>
</div>
</body></html>`;
}

// ─── User Confirmation Email Template ─────────────────
function userEmailHTML(userName: string, rating: number, feature: string) {
  const stars = "★".repeat(rating) + "☆".repeat(5 - rating);
  return `
<!DOCTYPE html><html><head><meta charset="utf-8"></head>
<body style="margin:0;padding:0;background:#0a0f1a;font-family:monospace;">
<div style="max-width:600px;margin:0 auto;padding:32px 16px;">

  <div style="background:linear-gradient(135deg,#0d1117,#111827);border:1px solid #1e3a5f;border-radius:16px;padding:32px;margin-bottom:24px;text-align:center;">
    <h1 style="margin:0 0 4px;font-size:24px;letter-spacing:4px;color:#e2e8f0;">FORTIFY<span style="color:#00e5ff;">AI</span></h1>
    <p style="margin:0;color:#6b7f99;font-size:12px;letter-spacing:2px;">FEEDBACK CONFIRMATION</p>
  </div>

  <div style="background:rgba(0,255,136,0.05);border:1px solid rgba(0,255,136,0.2);border-radius:12px;padding:24px;margin-bottom:24px;text-align:center;">
    <div style="font-size:48px;margin-bottom:16px;">✅</div>
    <h2 style="margin:0 0 8px;color:#00ff88;font-size:20px;">Thank You, ${userName}!</h2>
    <p style="margin:0;color:#6b7f99;font-size:13px;line-height:1.6;">Your feedback has been successfully submitted.<br>We really appreciate you helping us improve FortifyAI.</p>
  </div>

  <div style="background:#0d1117;border:1px solid #1a2332;border-radius:12px;padding:24px;margin-bottom:24px;">
    <p style="margin:0 0 16px;color:#6b7f99;font-size:11px;letter-spacing:2px;text-transform:uppercase;">Your Feedback Summary</p>
    <table style="width:100%;border-collapse:collapse;">
      <tr><td style="padding:8px 0;color:#6b7f99;font-size:12px;width:140px;">Your Rating</td><td style="padding:8px 0;color:#fbbf24;font-size:16px;">${stars}</td></tr>
      <tr><td style="padding:8px 0;color:#6b7f99;font-size:12px;">Favourite Feature</td><td style="padding:8px 0;color:#e2e8f0;font-size:13px;">${feature}</td></tr>
      <tr><td style="padding:8px 0;color:#6b7f99;font-size:12px;">Submitted On</td><td style="padding:8px 0;color:#e2e8f0;font-size:13px;">${new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}</td></tr>
    </table>
  </div>

  <div style="background:#0d1117;border:1px solid #1a2332;border-radius:12px;padding:24px;margin-bottom:24px;">
    <p style="margin:0 0 16px;color:#6b7f99;font-size:11px;letter-spacing:2px;text-transform:uppercase;">What Happens Next?</p>
    <p style="margin:0 0 10px;color:#e2e8f0;font-size:13px;">→ Our team will review your feedback carefully.</p>
    <p style="margin:0 0 10px;color:#e2e8f0;font-size:13px;">→ Your suggestions will help us prioritize new features.</p>
    <p style="margin:0;color:#e2e8f0;font-size:13px;">→ We are constantly improving FortifyAI based on user input.</p>
  </div>

  <div style="text-align:center;margin-bottom:24px;">
    <a href="${process.env.NEXT_PUBLIC_APP_URL}/dashboard" style="display:inline-block;background:linear-gradient(135deg,#00e5ff,#00b4cc);color:#0a0f1a;font-weight:bold;font-size:13px;padding:14px 32px;border-radius:8px;text-decoration:none;letter-spacing:1px;">BACK TO DASHBOARD →</a>
  </div>

  <p style="text-align:center;color:#6b7f99;font-size:11px;margin:0;">© FortifyAI • Deepfake Detection Platform</p>
</div>
</body></html>`;
}

// ─── POST — Submit feedback ───────────────────────────
export async function POST(req: Request) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "You must be logged in" }, { status: 401 });
    }

    const { rating, accuracy, usability, feature, suggestion, recommend } = await req.json();

    if (!rating || !accuracy || !usability || !feature || !suggestion || recommend === undefined) {
      return NextResponse.json({ error: "All fields are required" }, { status: 400 });
    }

    if (rating < 1 || rating > 5) {
      return NextResponse.json({ error: "Rating must be between 1 and 5" }, { status: 400 });
    }

    // ─── Save to database ─────────────────────────────
    const feedback = await prisma.feedback.create({
      data: { userId: session.userId, rating, accuracy, usability, feature, suggestion, recommend },
    });

    // ─── Fetch user details for emails ───────────────
    const user = await prisma.user.findUnique({
      where: { id: session.userId },
      select: { name: true, email: true },
    });

    const userName  = user?.name  ?? "A User";
    const userEmail = user?.email ?? "";
    const adminEmail = "adminfortifyai@gmail.com";

    // ─── Send email to admin ──────────────────────────
    try {
      await transporter.sendMail({
        from:    process.env.SMTP_FROM,
        to:      adminEmail,
        subject: `💬 New Feedback from ${userName} — FortifyAI`,
        html:    adminEmailHTML(userName, userEmail, rating, accuracy, usability, feature, suggestion, recommend),
      });
    } catch (err) {
      console.error("[ADMIN_EMAIL_ERROR]", err);
    }

    // ─── Send confirmation email to user ─────────────
    try {
      await transporter.sendMail({
        from:    process.env.SMTP_FROM,
        to:      userEmail,
        subject: `✅ We received your feedback — FortifyAI`,
        html:    userEmailHTML(userName, rating, feature),
      });
    } catch (err) {
      console.error("[USER_EMAIL_ERROR]", err);
    }

    return NextResponse.json({ message: "Feedback submitted successfully!", feedback }, { status: 201 });
  } catch (error) {
    console.error("[FEEDBACK_SUBMIT_ERROR]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// ─── GET — Fetch all feedback (admin only) ────────────
export async function GET(req: Request) {
  const authError = await verifyAdminFromRequest(req);
  if (authError) return authError;

  try {
    const feedbacks = await prisma.feedback.findMany({
      include: { user: { select: { id: true, name: true, email: true } } },
      orderBy: { createdAt: "desc" },
    });

    const avgRating =
      feedbacks.length > 0
        ? (feedbacks.reduce((sum, f) => sum + f.rating, 0) / feedbacks.length).toFixed(1)
        : "0";

    const recommendCount = feedbacks.filter((f) => f.recommend).length;

    return NextResponse.json({
      feedbacks,
      stats: {
        total: feedbacks.length,
        avgRating,
        recommendCount,
        recommendPercent: feedbacks.length > 0 ? Math.round((recommendCount / feedbacks.length) * 100) : 0,
      },
    });
  } catch (error) {
    console.error("[FEEDBACK_FETCH_ERROR]", error);
    return NextResponse.json({ error: "Failed to fetch feedback" }, { status: 500 });
  }
}