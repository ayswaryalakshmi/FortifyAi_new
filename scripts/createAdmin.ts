// scripts/create-admin.ts
// Migration Script 2 — Creates the admin user in the database
// Run with: npx ts-node --compiler-options '{"module":"CommonJS"}' scripts/create-admin.ts

import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

// ─────────────────────────────────────────────────────────
// ✏️  CONFIGURE YOUR ADMIN CREDENTIALS HERE
// ─────────────────────────────────────────────────────────
const ADMIN_NAME = "Admin";
const ADMIN_EMAIL = "adminfortifyai@gmail.com";       // ← Change this
const ADMIN_PASSWORD = "Admin@FortifyAI2026";   // ← Change this (must be strong)
// ─────────────────────────────────────────────────────────

async function main() {
	console.log("🚀 Starting migration: Creating admin user...\n");

	// ─── Check if admin already exists ──────────────────
	const existingAdmin = await prisma.user.findUnique({
		where: { email: ADMIN_EMAIL.toLowerCase() },
	});

	if (existingAdmin) {
		if (existingAdmin.role === "admin") {
			console.log(`⚠️  Admin user already exists: ${existingAdmin.email}`);
			console.log("✅ No changes made. Admin is already set up correctly.");
			return;
		} else {
			// User exists but isn't admin — promote them
			const promoted = await prisma.user.update({
				where: { email: ADMIN_EMAIL.toLowerCase() },
				data: { role: "admin" },
			});
			console.log(`✅ Existing user promoted to admin: ${promoted.email}`);
			return;
		}
	}

	// ─── Hash the admin password ─────────────────────────
	console.log("🔐 Hashing admin password...");
	const hashedPassword = await bcrypt.hash(ADMIN_PASSWORD, 12);

	// ─── Create the admin user ───────────────────────────
	const admin = await prisma.user.create({
		data: {
			name: ADMIN_NAME,
			email: ADMIN_EMAIL.toLowerCase(),
			hashedPassword,
			role: "admin",
		},
	});

	console.log("✅ Admin user created successfully!\n");
	console.log("─".repeat(50));
	console.log(`  ID:    ${admin.id}`);
	console.log(`  Name:  ${admin.name}`);
	console.log(`  Email: ${admin.email}`);
	console.log(`  Role:  ${admin.role}`);
	console.log("─".repeat(50));
	console.log("\n⚠️  IMPORTANT: Save these credentials securely!");
	console.log(`  Email:    ${ADMIN_EMAIL}`);
	console.log(`  Password: ${ADMIN_PASSWORD}`);
	console.log("\n✅ Migration 2 complete! Admin user is ready.");
}

main()
	.catch((error) => {
		console.error("❌ Migration failed:", error);
		process.exit(1);
	})
	.finally(async () => {
		await prisma.$disconnect();
	});
