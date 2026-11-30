import { NextRequest, NextResponse } from "next/server";
import prisma from "@/src/lib/prisma";
import { Role } from "@/src/generated/prisma/client";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import { getServerSession } from "next-auth";
import { authOptions } from "@/src/app/api/auth/[...nextauth]/route";
import { sendEmployeeAccountEmail } from "@/src/lib/mailer";

async function getAuthorizedActor(req: NextRequest) {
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
    select: {
      id: true,
      role: true,
      isActive: true,
      shopId: true,
      shops: { select: { id: true, name: true } },
    },
  });

  if (
    !actor ||
    !actor.isActive ||
    (actor.role !== Role.ADMIN && actor.role !== Role.STAFF && actor.role !== Role.PROVIDER)
  ) {
    return null;
  }

  return actor;
}

function resolveAllowedShopId(
  actor: NonNullable<Awaited<ReturnType<typeof getAuthorizedActor>>>,
  requestedShopId: number | null
): { allowed: boolean; shopId: number | null } {
  if (actor.role === Role.ADMIN || actor.role === Role.STAFF) {
    return { allowed: true, shopId: requestedShopId };
  }

  // PROVIDER chỉ được thao tác trên công ty của chính họ
  const ownedShopIds = actor.shops.map((s) => s.id);
  if (actor.shopId && !ownedShopIds.includes(actor.shopId)) {
    ownedShopIds.push(actor.shopId);
  }

  if (ownedShopIds.length === 0) {
    return { allowed: false, shopId: null };
  }

  if (requestedShopId && ownedShopIds.includes(requestedShopId)) {
    return { allowed: true, shopId: requestedShopId };
  }

  if (!requestedShopId) {
    return { allowed: true, shopId: ownedShopIds[0] };
  }

  return { allowed: false, shopId: null };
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
    const actor = await getAuthorizedActor(req);
    if (!actor) {
      return NextResponse.json(
        { success: false, message: "Bạn không có quyền truy cập quản lý nhân viên" },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const employeeIdParam = searchParams.get("id");
    const shopIdParam = searchParams.get("shopId");
    const requestedShopId = shopIdParam && shopIdParam !== "ALL" ? Number(shopIdParam) : null;
    const roleFilter = searchParams.get("role");
    const query = searchParams.get("q")?.trim();
    const available = searchParams.get("available") === "true";

    // Xem chi tiết 1 nhân viên (kèm danh sách đơn hàng và đánh giá của nhân viên đó)
    if (employeeIdParam) {
      const empId = Number(employeeIdParam);
      if (isNaN(empId) || empId <= 0) {
        return NextResponse.json({ success: false, message: "ID nhân viên không hợp lệ" }, { status: 400 });
      }

      const emp = await prisma.user.findUnique({
        where: { id: empId },
        select: {
          id: true,
          fullName: true,
          email: true,
          phone: true,
          role: true,
          isActive: true,
          shopId: true,
          createdAt: true,
          shop: { select: { id: true, name: true } },
          cleanerBookings: {
            orderBy: { scheduledDate: "desc" },
            include: {
              service: { select: { id: true, title: true } },
              customer: { select: { id: true, fullName: true, phone: true } },
              review: {
                select: {
                  id: true,
                  rating: true,
                  comment: true,
                  images: true,
                  aspectSentiments: true,
                  createdAt: true,
                },
              },
            },
          },
        },
      });

      if (!emp) {
        return NextResponse.json({ success: false, message: "Không tìm thấy nhân viên" }, { status: 404 });
      }

      const detailScope = resolveAllowedShopId(actor, emp.shopId);
      if (!detailScope.allowed) {
        return NextResponse.json(
          { success: false, message: "Bạn không có quyền xem thông tin nhân viên của công ty khác" },
          { status: 403 }
        );
      }

      const bookings = emp.cleanerBookings.map((b) => ({
        id: b.id,
        bookingCode: b.bookingCode,
        scheduledDate: b.scheduledDate.toISOString(),
        address: b.address,
        totalPrice: Number(b.totalPrice),
        status: b.status,
        serviceTitle: b.service.title,
        customerName: b.customer.fullName || "Khách hàng",
        customerPhone: b.customer.phone || "---",
        hasReview: Boolean(b.review),
      }));

      const reviews = emp.cleanerBookings
        .filter((b) => b.review !== null)
        .map((b) => ({
          id: b.review!.id,
          bookingCode: b.bookingCode,
          serviceTitle: b.service.title,
          customerName: b.customer.fullName || "Khách hàng",
          rating: b.review!.rating,
          comment: b.review!.comment || "Đánh giá không có lời bình",
          aspectSentiments: Array.isArray(b.review!.aspectSentiments) ? b.review!.aspectSentiments : [],
          createdAt: b.review!.createdAt.toISOString(),
        }));

      const completedJobs = bookings.filter((b) => b.status === "COMPLETED").length;
      const avgRating =
        reviews.length > 0
          ? Number((reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length).toFixed(1))
          : 0;

      return NextResponse.json({
        success: true,
        detail: {
          id: emp.id,
          fullName: emp.fullName || "Chưa đặt tên",
          email: emp.email,
          phone: emp.phone,
          role: emp.role,
          isActive: emp.isActive,
          shopId: emp.shopId,
          shopName: emp.shop?.name || "---",
          createdAt: emp.createdAt.toISOString().split("T")[0],
          stats: {
            totalJobs: bookings.length,
            completedJobs,
            totalReviews: reviews.length,
            averageRating: avgRating,
          },
          bookings,
          reviews,
        },
      });
    }

    // Lấy danh sách nhân viên tự do (chưa thuộc công ty nào) để thêm vào công ty
    if (available) {
      const freeUsers = await prisma.user.findMany({
        where: {
          shopId: null,
          role: { in: [Role.CLEANER, Role.STAFF] },
          isActive: true,
        },
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          fullName: true,
          email: true,
          phone: true,
          role: true,
          createdAt: true,
        },
      });

      return NextResponse.json({
        success: true,
        availableEmployees: freeUsers.map((u) => ({
          id: u.id,
          fullName: u.fullName || "Chưa cập nhật tên",
          email: u.email,
          phone: u.phone,
          role: u.role,
          createdAt: u.createdAt.toISOString().split("T")[0],
        })),
      });
    }

    const scope = resolveAllowedShopId(actor, requestedShopId);
    if (!scope.allowed) {
      return NextResponse.json(
        { success: false, message: "Bạn không có quyền xem nhân viên của công ty này" },
        { status: 403 }
      );
    }

    const where: Record<string, unknown> = {
      role: { in: [Role.CLEANER, Role.STAFF] },
    };

    if (scope.shopId) {
      where.shopId = scope.shopId;
    } else {
      // Nếu là ADMIN xem toàn bộ: chỉ hiện nhân viên đã gắn công ty hoặc mọi CLEANER/STAFF
      where.shopId = { not: null };
    }

    if (roleFilter === "CLEANER" || roleFilter === "STAFF") {
      where.role = roleFilter as Role;
    }

    if (query) {
      where.OR = [
        { fullName: { contains: query } },
        { email: { contains: query } },
        { phone: { contains: query } },
      ];
    }

    const employees = await prisma.user.findMany({
      where,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        role: true,
        isActive: true,
        shopId: true,
        createdAt: true,
        shop: {
          select: { id: true, name: true },
        },
        _count: {
          select: { cleanerBookings: true },
        },
      },
    });

    return NextResponse.json({
      success: true,
      employees: employees.map((e) => ({
        id: e.id,
        fullName: e.fullName || "Chưa đặt tên",
        email: e.email,
        phone: e.phone,
        role: e.role,
        isActive: e.isActive,
        shopId: e.shopId,
        shopName: e.shop?.name || "---",
        totalJobs: e._count.cleanerBookings,
        createdAt: e.createdAt.toISOString().split("T")[0],
      })),
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Lỗi server";
    return NextResponse.json({ success: false, message: msg }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const actor = await getAuthorizedActor(req);
    if (!actor) {
      return NextResponse.json(
        { success: false, message: "Bạn không có quyền thêm nhân viên" },
        { status: 403 }
      );
    }

    const body = await req.json();
    const {
      mode = "CREATE",
      shopId,
      fullName,
      email,
      phone,
      password,
      role = "CLEANER",
      identifier,
      userId,
      sendEmail = true,
    } = body;

    const parsedShopId = Number(shopId);
    const scope = resolveAllowedShopId(actor, isNaN(parsedShopId) ? null : parsedShopId);

    if (!scope.allowed || !scope.shopId) {
      return NextResponse.json(
        { success: false, message: "Vui lòng chọn công ty hợp lệ để thêm nhân viên" },
        { status: 400 }
      );
    }

    const targetShop = await prisma.shop.findUnique({
      where: { id: scope.shopId },
      select: { id: true, name: true },
    });

    if (!targetShop) {
      return NextResponse.json({ success: false, message: "Không tìm thấy công ty" }, { status: 404 });
    }

    const targetRole = role === "STAFF" ? Role.STAFF : Role.CLEANER;

    // CHẾ ĐỘ 1: THÊM NHÂN VIÊN CÓ SẴN VÀO CÔNG TY
    if (mode === "ASSIGN") {
      let existingUser = null;
      if (userId) {
        existingUser = await prisma.user.findUnique({
          where: { id: Number(userId) },
          select: { id: true, fullName: true, email: true, phone: true, role: true, shopId: true, shops: { select: { id: true } } },
        });
      } else if (identifier) {
        const cleanId = String(identifier).trim();
        existingUser = await prisma.user.findFirst({
          where: {
            OR: [{ email: cleanId.toLowerCase() }, { phone: cleanId }],
          },
          select: { id: true, fullName: true, email: true, phone: true, role: true, shopId: true, shops: { select: { id: true } } },
        });
      }

      if (!existingUser) {
        return NextResponse.json(
          { success: false, message: "Không tìm thấy tài khoản nhân viên với Email/SĐT đã nhập" },
          { status: 404 }
        );
      }

      if (existingUser.role === Role.ADMIN || existingUser.role === Role.PROVIDER || existingUser.shops.length > 0) {
        return NextResponse.json(
          { success: false, message: "Không thể gán tài khoản Quản trị viên hoặc Chủ doanh nghiệp làm nhân viên" },
          { status: 400 }
        );
      }

      if (existingUser.shopId && existingUser.shopId !== targetShop.id) {
        return NextResponse.json(
          { success: false, message: "Nhân viên này hiện đang trực thuộc một công ty khác" },
          { status: 409 }
        );
      }

      const updated = await prisma.user.update({
        where: { id: existingUser.id },
        data: {
          shopId: targetShop.id,
          role: existingUser.role === Role.CUSTOMER ? targetRole : existingUser.role,
        },
        select: {
          id: true,
          fullName: true,
          email: true,
          phone: true,
          role: true,
          isActive: true,
          shopId: true,
          createdAt: true,
        },
      });

      return NextResponse.json({
        success: true,
        message: `Đã thêm nhân viên "${updated.fullName || updated.email}" vào ${targetShop.name}!`,
        employee: {
          id: updated.id,
          fullName: updated.fullName || "Chưa đặt tên",
          email: updated.email,
          phone: updated.phone,
          role: updated.role,
          isActive: updated.isActive,
          shopId: updated.shopId,
          shopName: targetShop.name,
          totalJobs: 0,
          createdAt: updated.createdAt.toISOString().split("T")[0],
        },
      });
    }

    // CHẾ ĐỘ 2: TẠO TÀI KHOẢN NHÂN VIÊN MỚI CHO CÔNG TY
    const trimmedName = String(fullName || "").trim();
    const trimmedEmail = String(email || "").trim().toLowerCase();
    const trimmedPhone = phone ? String(phone).trim() : "";

    if (!trimmedName) {
      return NextResponse.json({ success: false, message: "Vui lòng nhập họ tên nhân viên" }, { status: 400 });
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!trimmedEmail || !emailRegex.test(trimmedEmail)) {
      return NextResponse.json({ success: false, message: "Vui lòng nhập email hợp lệ cho nhân viên" }, { status: 400 });
    }

    const plainPassword =
      password && String(password).trim().length > 0
        ? String(password).trim()
        : generateSecurePassword(10);

    if (plainPassword.length < 6) {
      return NextResponse.json(
        { success: false, message: "Mật khẩu phải có ít nhất 6 ký tự" },
        { status: 400 }
      );
    }

    const dupEmail = await prisma.user.findUnique({
      where: { email: trimmedEmail },
      select: { id: true },
    });
    if (dupEmail) {
      return NextResponse.json(
        { success: false, message: "Email này đã tồn tại trên hệ thống. Bạn có thể dùng chức năng 'Thêm nhân viên có sẵn'." },
        { status: 409 }
      );
    }

    if (trimmedPhone) {
      const dupPhone = await prisma.user.findUnique({
        where: { phone: trimmedPhone },
        select: { id: true },
      });
      if (dupPhone) {
        return NextResponse.json(
          { success: false, message: "Số điện thoại này đã được sử dụng" },
          { status: 409 }
        );
      }
    }

    const hashedPassword = await bcrypt.hash(plainPassword, 10);

    const newEmployee = await prisma.user.create({
      data: {
        fullName: trimmedName,
        email: trimmedEmail,
        phone: trimmedPhone || null,
        password: hashedPassword,
        role: targetRole,
        shopId: targetShop.id,
        emailVerified: new Date(),
        isActive: true,
      },
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        role: true,
        isActive: true,
        shopId: true,
        createdAt: true,
      },
    });

    let emailSent = false;
    if (sendEmail) {
      emailSent = await sendEmployeeAccountEmail({
        toEmail: trimmedEmail,
        companyName: targetShop.name,
        fullName: trimmedName,
        password: plainPassword,
        roleLabel: targetRole === Role.STAFF ? "Nhân viên vận hành" : "Nhân viên dọn dẹp",
      });
    }

    return NextResponse.json({
      success: true,
      emailSent,
      message: sendEmail
        ? emailSent
          ? `Đã tạo tài khoản nhân viên "${trimmedName}" và gửi thông tin về email ${trimmedEmail}!`
          : `Đã tạo tài khoản nhân viên "${trimmedName}" (gửi email thất bại, vui lòng cấp mật khẩu trực tiếp).`
        : `Đã tạo tài khoản nhân viên "${trimmedName}" cho ${targetShop.name}!`,
      employee: {
        id: newEmployee.id,
        fullName: newEmployee.fullName || trimmedName,
        email: newEmployee.email,
        phone: newEmployee.phone,
        role: newEmployee.role,
        isActive: newEmployee.isActive,
        shopId: newEmployee.shopId,
        shopName: targetShop.name,
        totalJobs: 0,
        createdAt: newEmployee.createdAt.toISOString().split("T")[0],
      },
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Lỗi server";
    return NextResponse.json({ success: false, message: msg }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const actor = await getAuthorizedActor(req);
    if (!actor) {
      return NextResponse.json({ success: false, message: "Không có quyền cập nhật nhân viên" }, { status: 403 });
    }

    const body = await req.json();
    const { employeeId, fullName, phone, role, isActive, newPassword } = body;

    const targetId = Number(employeeId);
    if (!targetId) {
      return NextResponse.json({ success: false, message: "Thiếu ID nhân viên" }, { status: 400 });
    }

    const existing = await prisma.user.findUnique({
      where: { id: targetId },
      select: { id: true, shopId: true, role: true },
    });

    if (!existing) {
      return NextResponse.json({ success: false, message: "Không tìm thấy nhân viên" }, { status: 404 });
    }

    const scope = resolveAllowedShopId(actor, existing.shopId);
    if (!scope.allowed) {
      return NextResponse.json(
        { success: false, message: "Bạn không có quyền chỉnh sửa nhân viên của công ty khác" },
        { status: 403 }
      );
    }

    const updateData: Record<string, unknown> = {};
    if (fullName !== undefined && String(fullName).trim()) {
      updateData.fullName = String(fullName).trim();
    }
    if (phone !== undefined) {
      const cleanPhone = String(phone).trim();
      updateData.phone = cleanPhone || null;
    }
    if (role === "CLEANER" || role === "STAFF") {
      updateData.role = role as Role;
    }
    if (typeof isActive === "boolean") {
      updateData.isActive = isActive;
    }
    if (newPassword && String(newPassword).trim().length >= 6) {
      updateData.password = await bcrypt.hash(String(newPassword).trim(), 10);
    }

    const updated = await prisma.user.update({
      where: { id: targetId },
      data: updateData,
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        role: true,
        isActive: true,
        shopId: true,
      },
    });

    return NextResponse.json({
      success: true,
      message: "Cập nhật thông tin nhân viên thành công!",
      employee: updated,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Lỗi server";
    return NextResponse.json({ success: false, message: msg }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const actor = await getAuthorizedActor(req);
    if (!actor) {
      return NextResponse.json({ success: false, message: "Không có quyền gỡ nhân viên" }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const employeeId = Number(searchParams.get("id"));

    if (!employeeId) {
      return NextResponse.json({ success: false, message: "Thiếu ID nhân viên" }, { status: 400 });
    }

    const existing = await prisma.user.findUnique({
      where: { id: employeeId },
      select: { id: true, shopId: true, role: true },
    });

    if (!existing) {
      return NextResponse.json({ success: false, message: "Không tìm thấy nhân viên" }, { status: 404 });
    }

    const scope = resolveAllowedShopId(actor, existing.shopId);
    if (!scope.allowed) {
      return NextResponse.json(
        { success: false, message: "Bạn không có quyền gỡ nhân viên của công ty khác" },
        { status: 403 }
      );
    }

    await prisma.user.update({
      where: { id: employeeId },
      data: { shopId: null },
    });

    return NextResponse.json({
      success: true,
      message: "Đã gỡ nhân viên khỏi công ty!",
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Lỗi server";
    return NextResponse.json({ success: false, message: msg }, { status: 500 });
  }
}
