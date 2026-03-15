// scripts/migrate-add-roles.ts
// Migration Script 1 — Adds "user" role to all existing users in DB
// Run with: npx ts-node --compiler-options '{"module":"CommonJS"}' scripts/migrate-add-roles.ts

import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
	console.log("🚀 Starting migration: Adding roles to existing users...\n");

	// ─── Count total users ───────────────────────────────
	const totalUsers = await prisma.user.count();
	console.log(`📊 Total users found in database: ${totalUsers}`);

	if (totalUsers === 0) {
		console.log("⚠️  No users found. Nothing to migrate.");
		return;
	}

	// ─── Update all users that don't have a role yet ─────
	// MongoDB with Prisma: updateMany sets role = "user" for ALL existing users
	const updated = await prisma.user.updateMany({
		data: {
			role: "user",
		},
	});

	console.log(`✅ Successfully updated ${updated.count} users with role: "user"\n`);

	// ─── Verify the migration ────────────────────────────
	const usersWithRole = await prisma.user.findMany({
		select: {
			id: true,
			name: true,
			email: true,
			role: true,
			createdAt: true,
		},
		orderBy: { createdAt: "asc" },
	});

	console.log("📋 Users after migration:");
	console.log("─".repeat(70));
	usersWithRole.forEach((user, index) => {
		console.log(
			`  ${index + 1}. ${user.name.padEnd(20)} | ${user.email.padEnd(30)} | Role: ${user.role}`,
		);
	});
	console.log("─".repeat(70));
	console.log("\n✅ Migration 1 complete! All existing users now have role: user");
}

main()
	.catch((error) => {
		console.error("❌ Migration failed:", error);
		process.exit(1);
	})
	.finally(async () => {
		await prisma.$disconnect();
	});
