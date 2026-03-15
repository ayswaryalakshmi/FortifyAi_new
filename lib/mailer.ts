// lib/mailer.ts
// Nodemailer configuration for OTP delivery

import nodemailer from "nodemailer";

export const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || "smtp.gmail.com",
  port: Number(process.env.SMTP_PORT) || 587,
  secure: false,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

// ─── Send OTP Email ────────────────────────────────────
export async function sendOtpEmail(
  email: string,
  otp: string,
  name: string
): Promise<void> {
  const html = `
    <div style="font-family: 'Segoe UI', sans-serif; max-width: 480px; margin: 0 auto; background: #06080d; border: 1px solid #1a2332; border-radius: 12px; overflow: hidden;">
      <div style="padding: 32px 24px; text-align: center; background: linear-gradient(135deg, #0c1017 0%, #111820 100%);">
        <h1 style="color: #00e5ff; font-size: 28px; margin: 0 0 8px; letter-spacing: 4px;">FORTIFY<span style="color: #e8edf5;">AI</span></h1>
        <p style="color: #6b7a8d; font-size: 13px; margin: 0;">Image Forgery Detection Platform</p>
      </div>
      <div style="padding: 32px 24px; text-align: center;">
        <p style="color: #e8edf5; font-size: 16px; margin: 0 0 8px;">Hello, ${name}</p>
        <p style="color: #6b7a8d; font-size: 14px; margin: 0 0 24px;">Your verification code is:</p>
        <div style="background: #111820; border: 1px solid #1a2332; border-radius: 8px; padding: 20px; margin: 0 0 24px;">
          <span style="color: #00e5ff; font-size: 36px; letter-spacing: 12px; font-weight: bold; font-family: monospace;">${otp}</span>
        </div>
        <p style="color: #6b7a8d; font-size: 13px; margin: 0;">This code expires in <strong style="color: #ffaa00;">5 minutes</strong>.</p>
        <p style="color: #6b7a8d; font-size: 13px; margin: 8px 0 0;">If you didn't request this, ignore this email.</p>
      </div>
      <div style="padding: 16px 24px; text-align: center; border-top: 1px solid #1a2332;">
        <p style="color: #3a4a5c; font-size: 11px; margin: 0;">© ${new Date().getFullYear()} FortifyAI — Secured by AI</p>
      </div>
    </div>
  `;

  await transporter.sendMail({
    from: process.env.SMTP_FROM || '"FortifyAI" <noreply@fortifyai.com>',
    to: email,
    subject: `${otp} — Your FortifyAI Verification Code`,
    html,
  });
}
