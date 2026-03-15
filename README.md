# FortifyAI — AI Image Forgery Detection Platform

> Advanced neural analysis for detecting AI-generated imagery and digital forgeries.

![Next.js](https://img.shields.io/badge/Next.js-14-black)
![Prisma](https://img.shields.io/badge/Prisma-5-blue)
![MongoDB](https://img.shields.io/badge/MongoDB-Atlas-47A248)
![Tailwind](https://img.shields.io/badge/Tailwind-3.4-06B6D4)
![GSAP](https://img.shields.io/badge/GSAP-3.12-88CE02)

---

## 🚀 Quick Start

### Prerequisites

- Node.js 18+
- MongoDB Atlas account (free tier works)
- Gmail or SMTP credentials for OTP emails

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment

Copy `.env.example` to `.env` and fill in your values:

```bash
cp .env.example .env
```

Required variables:
- `DATABASE_URL` — MongoDB Atlas connection string
- `JWT_SECRET` — Minimum 32 character secret key
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` — Email SMTP config
- `SMTP_FROM` — Sender email address

### 3. Setup Database

```bash
npx prisma db push
```

This creates all collections and indexes in your MongoDB Atlas cluster automatically.

### 4. Run Development Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000)

---

## 📁 Project Structure

```
fortifyai/
├── app/
│   ├── (auth)/
│   │   ├── login/page.tsx          # Login page
│   │   ├── signup/page.tsx         # Signup page
│   │   └── verify-otp/page.tsx     # OTP verification
│   ├── api/
│   │   ├── auth/
│   │   │   ├── login/route.ts      # Login + OTP trigger
│   │   │   ├── logout/route.ts     # Session destroy
│   │   │   ├── session/route.ts    # Session check
│   │   │   ├── signup/route.ts     # User registration
│   │   │   └── verify-otp/route.ts # OTP verification
│   │   ├── analyze/route.ts        # Mock analysis endpoint
│   │   ├── upload/route.ts         # Image upload
│   │   └── uploads/route.ts        # List user uploads
│   ├── dashboard/page.tsx          # User dashboard
│   ├── upload/page.tsx             # Upload & analysis
│   ├── layout.tsx                  # Root layout
│   └── page.tsx                    # Landing page
├── lib/
│   ├── auth.ts                     # JWT session management
│   ├── mailer.ts                   # Nodemailer OTP emails
│   ├── otp.ts                      # OTP generation/verification
│   ├── prisma.ts                   # Prisma client singleton
│   └── validation.ts              # Form validation rules
├── prisma/
│   └── schema.prisma              # MongoDB schema
├── styles/
│   └── globals.css                # Global styles + Tailwind
├── middleware.ts                   # Route protection
├── tailwind.config.ts             # Tailwind configuration
└── package.json
```

---

## 🔐 Authentication Flow

1. **Signup** → User registers with name, email, password (bcrypt hashed)
2. **Login** → Credentials verified → 6-digit OTP sent via email
3. **Verify OTP** → OTP validated → JWT session created (httpOnly cookie)
4. **Protected Routes** → Middleware checks JWT on `/dashboard` and `/upload`

---

## 🍃 MongoDB Atlas Setup

1. Go to [mongodb.com/atlas](https://www.mongodb.com/atlas) and create a free cluster
2. Create a database user (Database Access → Add New Database User)
3. Whitelist your IP (Network Access → Add IP Address → Allow from Anywhere for dev)
4. Get connection string (Connect → Drivers → Copy the connection string)
5. Replace `<username>`, `<password>`, and add `/fortifyai` as the database name

```env
DATABASE_URL="mongodb+srv://myuser:mypassword@cluster0.abc123.mongodb.net/fortifyai?retryWrites=true&w=majority"
```

---

## 🎨 Design System

- **Font Stack**: Orbitron (display), Rajdhani (body), JetBrains Mono (code)
- **Color Palette**: Dark cybersecurity theme with cyan accents (#00e5ff)
- **Effects**: Glassmorphism, hex grid backgrounds, radial glows, scan lines
- **Animations**: GSAP-powered page transitions, staggered reveals, score counters

---

## 🚢 Deploy to Vercel

1. Push to GitHub
2. Import in Vercel
3. Add `DATABASE_URL` and other environment variables
4. Deploy

---

## 📋 Phase 1 Status

- [x] Premium landing page with GSAP animations
- [x] Signup with password strength meter
- [x] Login with OTP delivery
- [x] OTP verification with segmented input
- [x] JWT session management + middleware
- [x] User dashboard with stats and history
- [x] Image upload (drag & drop + file picker)
- [x] Mock analysis with animated results
- [x] React Toastify notifications
- [x] Prisma ORM + MongoDB Atlas
- [ ] Real ML model integration (Phase 2)

---

## License

MIT
