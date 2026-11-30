import { NextRequest, NextResponse } from "next/server";
import prisma from "@/src/lib/prisma";
import { ApprovalStatus, Role } from "@/src/generated/prisma/client";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import { getServerSession } from "next-auth";
import { authOptions } from "@/src/app/api/auth/[...nextauth]/route";
import { sendProviderAccountEmail } from "@/src/lib/mailer";

async function getAdminOrStaffActor(req: NextRequest) {
  let userId: number | null = null;
  const sessionCookie = req.cookies.get("cleanmate_session")?.value;
  if (sessionCookie) {
    const parsedId = parseInt(sessionCookie, 10);
    if (!isNaN(parsedId)) userId = parsedId;
  }

  if (!userId) {
    const nextAuthSession = await getServerSession(authOptions);
    if (nextAuthSession?.user?.id) {
      const parsedId = parseInt(nextAuthSession.user.id, 10);
      if (!isNaN(parsedId)) userId = parsedId;
    } else if (nextAuthSession?.user?.email) {
      const userByEmail = await prisma.user.findUnique({
        where: { email: nextAuthSession.user.email },
        select: { id: true },
      });
      if (userByEmail) userId = userByEmail.id;
    }
  }

  if (!userId) return null;

  const actor = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, role: true, isActive: true },
  });

  if (!actor || !actor.isActive || (actor.role !== Role.ADMIN && actor.role !== Role.STAFF)) {
    return null;
  }

  return actor;
}

function generateSecurePassword(length = 10): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789@#";
  const bytes = crypto.randomBytes(length);
  let password = "";
  for (let i = 0; i < length; i++) {
    password += chars[bytes[i] % chars.length];
  }
  return password;
}

export async function GET(req: NextRequest) {
  try {
    const actor = await getAdminOrStaffActor(req);
    if (!actor) {
      return NextResponse.json(
        { success: false, message: "Bạn không có quyền truy cập danh sách đối tác (Chỉ ADMIN / STAFF)" },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status");
    const query = searchParams.get("q")?.toLowerCase();

    const where: Record<string, unknown> = {};

    if (status && status !== "ALL") {
      if (Object.values(ApprovalStatus).includes(status as ApprovalStatus)) {
        where.approvalStatus = status as ApprovalStatus;
      }
    }

    if (query) {
      where.OR = [
        { name: { contains: query } },
        { area: { contains: query } },
        { address: { contains: query } },
        { owner: { fullName: { contains: query } } },
        { owner: { phone: { contains: query } } },
        { owner: { email: { contains: query } } },
      ];
    }

    const shops = await prisma.shop.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: {
        owner: {
          select: {
            id: true,
            fullName: true,
            phone: true,
            email: true,
          },
        },
        _count: {
          select: {
            services: true,
          },
        },
      },
    });

    const formattedShops = shops.map((s) => ({
      id: s.id,
      name: s.name,
      slug: s.slug,
      description: s.description,
      address: s.address || "Chưa cập nhật",
      area: s.area || "TP. Hồ Chí Minh",
      rating: s.rating,
      totalReviews: s.totalReviews,
      approvalStatus: s.approvalStatus,
      servicesCount: s._count.services,
      ownerId: s.ownerId,
      ownerName: s.owner.fullName || "Chưa đặt tên",
      ownerPhone: s.owner.phone || "---",
      ownerEmail: s.owner.email,
      createdAt: s.createdAt.toISOString().split("T")[0],
    }));

    return NextResponse.json({ success: true, shops: formattedShops });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Lỗi server";
    return NextResponse.json({ success: false, message: msg }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const actor = await getAdminOrStaffActor(req);
    if (!actor) {
      return NextResponse.json(
        { success: false, message: "Chỉ Quản trị viên (ADMIN) hoặc Nhân viên (STAFF) mới có quyền cấp tài khoản doanh nghiệp" },
        { status: 403 }
      );
    }

    const body = await req.json();
    const {
      name,
      area,
      address,
      description,
      approvalStatus,
      ownerEmail,
      ownerFullName,
      ownerPhone,
      password,
    } = body;

    const trimmedName = String(name || "").trim();
    const trimmedEmail = String(ownerEmail || "").trim().toLowerCase();
    const trimmedPhone = ownerPhone ? String(ownerPhone).trim() : "";
    const trimmedOwnerName = String(ownerFullName || "").trim() || trimmedName;

    if (!trimmedName) {
      return NextResponse.json({ success: false, message: "Tên doanh nghiệp / nhà cung cấp là bắt buộc" }, { status: 400 });
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!trimmedEmail || !emailRegex.test(trimmedEmail)) {
      return NextResponse.json(
        { success: false, message: "Vui lòng nhập email doanh nghiệp hợp lệ để cấp tài khoản" },
        { status: 400 }
      );
    }

    const plainPassword = password && String(password).trim().length > 0
      ? String(password).trim()
      : generateSecurePassword(10);

    if (plainPassword.length < 6) {
      return NextResponse.json(
        { success: false, message: "Mật khẩu cấp cho doanh nghiệp phải có ít nhất 6 ký tự" },
        { status: 400 }
      );
    }

    // Kiểm tra email hoặc số điện thoại đã tồn tại chưa
    const existingEmail = await prisma.user.findUnique({
      where: { email: trimmedEmail },
      select: { id: true },
    });

    if (existingEmail) {
      return NextResponse.json(
        { success: false, message: "Email doanh nghiệp này đã tồn tại trên hệ thống. Vui lòng sử dụng email khác." },
        { status: 409 }
      );
    }

    if (trimmedPhone) {
      const existingPhone = await prisma.user.findUnique({
        where: { phone: trimmedPhone },
        select: { id: true },
      });
      if (existingPhone) {
        return NextResponse.json(
          { success: false, message: "Số điện thoại này đã được sử dụng cho tài khoản khác." },
          { status: 409 }
        );
      }
    }

    const hashedPassword = await bcrypt.hash(plainPassword, 10);
    const finalStatus =
      approvalStatus && Object.values(ApprovalStatus).includes(approvalStatus as ApprovalStatus)
        ? (approvalStatus as ApprovalStatus)
        : ApprovalStatus.APPROVED;

    const baseSlug = trimmedName
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    const slug = `${baseSlug || "shop"}-${Date.now().toString().slice(-4)}`;

    // Tạo User (PROVIDER) + Shop đồng thời trong transaction và gán shopId cho chủ doanh nghiệp
    const { newShop } = await prisma.$transaction(async (tx) => {
      const createdUser = await tx.user.create({
        data: {
          email: trimmedEmail,
          phone: trimmedPhone || null,
          password: hashedPassword,
          fullName: trimmedOwnerName,
          role: Role.PROVIDER,
          emailVerified: new Date(),
          isActive: true,
        },
      });

      const createdShop = await tx.shop.create({
        data: {
          name: trimmedName,
          slug,
          ownerId: createdUser.id,
          approvedById: finalStatus === ApprovalStatus.APPROVED ? actor.id : null,
          area: area || "TP. Hồ Chí Minh",
          address: address || "Hồ Chí Minh",
          description: description || `Nhà cung cấp dịch vụ chuyên nghiệp ${trimmedName}`,
          approvalStatus: finalStatus,
          rating: 5.0,
        },
        include: {
          owner: { select: { fullName: true, phone: true, email: true } },
        },
      });

      await tx.user.update({
        where: { id: createdUser.id },
        data: { shopId: createdShop.id },
      });

      return { newShop: createdShop };
    });

    // Gửi thông tin tài khoản và mật khẩu về email của doanh nghiệp
    const emailSent = await sendProviderAccountEmail({
      toEmail: trimmedEmail,
      companyName: trimmedName,
      fullName: trimmedOwnerName,
      password: plainPassword,
    });

    return NextResponse.json({
      success: true,
      emailSent,
      message: emailSent
        ? `Đã tạo doanh nghiệp "${trimmedName}" và gửi tài khoản/mật khẩu về email ${trimmedEmail}!`
        : `Đã tạo doanh nghiệp "${trimmedName}" và tài khoản đăng nhập, nhưng gửi email tới ${trimmedEmail} thất bại (vui lòng kiểm tra cấu hình SMTP).`,
      shop: {
        id: newShop.id,
        name: newShop.name,
        slug: newShop.slug,
        address: newShop.address,
        area: newShop.area,
        rating: newShop.rating,
        totalReviews: 0,
        approvalStatus: newShop.approvalStatus,
        servicesCount: 0,
        ownerId: newShop.ownerId,
        ownerName: newShop.owner.fullName || "Chưa đặt tên",
        ownerPhone: newShop.owner.phone || "---",
        ownerEmail: newShop.owner.email,
        createdAt: newShop.createdAt.toISOString().split("T")[0],
      },
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Lỗi server";
    return NextResponse.json({ success: false, message: msg }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const actor = await getAdminOrStaffActor(req);
    if (!actor) {
      return NextResponse.json(
        { success: false, message: "Bạn không có quyền chỉnh sửa doanh nghiệp" },
        { status: 403 }
      );
    }

    const body = await req.json();
    const { shopId, name, area, address, description, approvalStatus, rating } = body;

    if (!shopId) {
      return NextResponse.json({ success: false, message: "Thiếu ID gian hàng" }, { status: 400 });
    }

    const data: Record<string, unknown> = {};
    if (name) data.name = name;
    if (area !== undefined) data.area = area;
    if (address !== undefined) data.address = address;
    if (description !== undefined) data.description = description;
    if (approvalStatus && Object.values(ApprovalStatus).includes(approvalStatus as ApprovalStatus)) {
      data.approvalStatus = approvalStatus as ApprovalStatus;
      if (approvalStatus === ApprovalStatus.APPROVED) {
        data.approvedById = actor.id;
      }
    }
    if (rating !== undefined && !isNaN(Number(rating))) {
      data.rating = Number(rating);
    }

    const updated = await prisma.shop.update({
      where: { id: Number(shopId) },
      data,
      include: {
        owner: { select: { fullName: true, phone: true, email: true } },
        _count: { select: { services: true } },
      },
    });

    return NextResponse.json({
      success: true,
      message: "Cập nhật thông tin nhà cung cấp thành công!",
      shop: {
        id: updated.id,
        name: updated.name,
        slug: updated.slug,
        address: updated.address,
        area: updated.area,
        rating: updated.rating,
        totalReviews: updated.totalReviews,
        approvalStatus: updated.approvalStatus,
        servicesCount: updated._count.services,
        ownerId: updated.ownerId,
        ownerName: updated.owner.fullName || "---",
        ownerPhone: updated.owner.phone || "---",
        ownerEmail: updated.owner.email,
        createdAt: updated.createdAt.toISOString().split("T")[0],
      },
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Lỗi server";
    return NextResponse.json({ success: false, message: msg }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const actor = await getAdminOrStaffActor(req);
    if (!actor) {
      return NextResponse.json(
        { success: false, message: "Bạn không có quyền xóa doanh nghiệp" },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const shopId = Number(searchParams.get("id"));

    if (!shopId) {
      return NextResponse.json({ success: false, message: "Thiếu ID nhà cung cấp cần xóa" }, { status: 400 });
    }

    try {
      await prisma.shop.delete({ where: { id: shopId } });
    } catch {
      await prisma.shop.update({
        where: { id: shopId },
        data: { approvalStatus: "REJECTED" },
      });
    }

    return NextResponse.json({
      success: true,
      message: "Đã xóa/vô hiệu hóa nhà cung cấp thành công khỏi cơ sở dữ liệu!",
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Lỗi server";
    return NextResponse.json({ success: false, message: msg }, { status: 500 });
  }
}
