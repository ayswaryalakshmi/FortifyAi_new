// app/api/admin/users/route.ts

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyAdminFromRequest } from "@/lib/admin-auth";

// ─── GET all users ───────────────────────────────────────
export async function GET(req: Request) {
  const authError = await verifyAdminFromRequest(req);
  if (authError) return authError;

  try {
    const users = await prisma.user.findMany({
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        blocked: true,       // ← include blocked status
        createdAt: true,
        updatedAt: true,
        _count: {
          select: { uploads: true },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ users });
  } catch (error) {
    console.error("[ADMIN_USERS_ERROR]", error);
    return NextResponse.json({ error: "Failed to fetch users" }, { status: 500 });
  }
}

// ─── DELETE a user ───────────────────────────────────────
export async function DELETE(req: Request) {
  const authError = await verifyAdminFromRequest(req);
  if (authError) return authError;

  try {
    const { userId } = await req.json();
    if (!userId) return NextResponse.json({ error: "userId is required" }, { status: 400 });

    await prisma.user.delete({ where: { id: userId } });
    return NextResponse.json({ message: "User deleted successfully" });
  } catch (error) {
    console.error("[ADMIN_DELETE_USER_ERROR]", error);
    return NextResponse.json({ error: "Failed to delete user" }, { status: 500 });
  }
}

// ─── PATCH — Block or Unblock a user ────────────────────
export async function PATCH(req: Request) {
  const authError = await verifyAdminFromRequest(req);
  if (authError) return authError;

  try {
    const { userId, blocked } = await req.json();

    if (!userId || blocked === undefined) {
      return NextResponse.json({ error: "userId and blocked are required" }, { status: 400 });
    }

    const user = await prisma.user.update({
      where: { id: userId },
      data: { blocked },
      select: { id: true, name: true, email: true, blocked: true },
    });

    return NextResponse.json({
      message: blocked ? `User "${user.name}" has been blocked` : `User "${user.name}" has been unblocked`,
      user,
    });
  } catch (error) {
    console.error("[ADMIN_BLOCK_USER_ERROR]", error);
    return NextResponse.json({ error: "Failed to update user" }, { status: 500 });
  }
}