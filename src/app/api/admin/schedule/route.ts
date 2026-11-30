import { NextRequest, NextResponse } from "next/server";
import prisma from "@/src/lib/prisma";
import { BookingStatus, Role } from "@/src/generated/prisma/client";
import { getServerSession } from "next-auth";
import { authOptions } from "@/src/app/api/auth/[...nextauth]/route";

async function getScheduleActor(req: NextRequest) {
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
      shops: { select: { id: true } },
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

export async function GET(req: NextRequest) {
  try {
    const actor = await getScheduleActor(req);
    if (!actor) {
      return NextResponse.json(
        { success: false, message: "Bạn không có quyền truy cập lịch làm việc" },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const weekStartParam = searchParams.get("weekStart"); // YYYY-MM-DD
    const shopIdParam = searchParams.get("shopId");
    const cleanerIdParam = searchParams.get("cleanerId");

    // Xác định phạm vi 7 ngày
    const baseDate = weekStartParam ? new Date(`${weekStartParam}T00:00:00`) : new Date();
    const startOfWeek = new Date(baseDate);
    startOfWeek.setHours(0, 0, 0, 0);
    // Nếu không truyền weekStart, lùi về Thứ 2 tuần hiện tại
    if (!weekStartParam) {
      const day = startOfWeek.getDay();
      const diff = day === 0 ? -6 : 1 - day;
      startOfWeek.setDate(startOfWeek.getDate() + diff);
    }

    const endOfWeek = new Date(startOfWeek);
    endOfWeek.setDate(endOfWeek.getDate() + 6);
    endOfWeek.setHours(23, 59, 59, 999);

    // Xác định shopId được phép xem
    let targetShopId: number | null = null;
    if (actor.role === Role.PROVIDER) {
      const owned = actor.shops.map((s) => s.id);
      if (actor.shopId && !owned.includes(actor.shopId)) owned.push(actor.shopId);
      const reqShopId = shopIdParam ? Number(shopIdParam) : null;
      targetShopId = reqShopId && owned.includes(reqShopId) ? reqShopId : owned[0] || null;
      if (!targetShopId) {
        return NextResponse.json({ success: true, employees: [], bookings: [], unassignedBookings: [] });
      }
    } else if (shopIdParam && shopIdParam !== "ALL") {
      const parsed = Number(shopIdParam);
      if (!isNaN(parsed) && parsed > 0) targetShopId = parsed;
    }

    // 1. Lấy nhân viên thuộc shop (hoặc toàn hệ thống nếu Admin xem ALL)
    const employees = await prisma.user.findMany({
      where: {
        role: { in: [Role.CLEANER, Role.STAFF] },
        isActive: true,
        shopId: targetShopId ? targetShopId : { not: null },
      },
      orderBy: { fullName: "asc" },
      select: {
        id: true,
        fullName: true,
        phone: true,
        role: true,
        shopId: true,
        shop: { select: { id: true, name: true } },
      },
    });

    // 2. Lấy các đơn đặt lịch trong tuần
    const bookingWhere: Record<string, unknown> = {
      scheduledDate: {
        gte: startOfWeek,
        lte: endOfWeek,
      },
    };
    if (targetShopId) {
      bookingWhere.service = { shopId: targetShopId };
    }
    if (cleanerIdParam && cleanerIdParam !== "ALL") {
      if (cleanerIdParam === "UNASSIGNED") {
        bookingWhere.cleanerId = null;
      } else {
        const cid = Number(cleanerIdParam);
        if (!isNaN(cid)) bookingWhere.cleanerId = cid;
      }
    }

    const bookings = await prisma.booking.findMany({
      where: bookingWhere,
      orderBy: { scheduledDate: "asc" },
      include: {
        service: {
          select: {
            id: true,
            title: true,
            duration: true,
            shopId: true,
            shop: { select: { id: true, name: true } },
          },
        },
        customer: {
          select: { id: true, fullName: true, phone: true },
        },
        cleaner: {
          select: { id: true, fullName: true, phone: true },
        },
      },
    });

    // 3. Lấy toàn bộ đơn chưa phân công (công ty cần tự điều phối)
    const unassignedWhere: Record<string, unknown> = {
      cleanerId: null,
      status: { in: [BookingStatus.PENDING, BookingStatus.CONFIRMED] },
    };
    if (targetShopId) {
      unassignedWhere.service = { shopId: targetShopId };
    }

    const unassignedBookings = await prisma.booking.findMany({
      where: unassignedWhere,
      orderBy: { scheduledDate: "asc" },
      include: {
        service: {
          select: {
            id: true,
            title: true,
            shopId: true,
            shop: { select: { id: true, name: true } },
          },
        },
        customer: {
          select: { id: true, fullName: true, phone: true },
        },
      },
    });

    const formatBooking = (b: typeof bookings[number] | typeof unassignedBookings[number]) => ({
      id: b.id,
      bookingCode: b.bookingCode,
      scheduledDate: b.scheduledDate.toISOString(),
      status: b.status,
      totalPrice: Number(b.totalPrice),
      address: b.address,
      note: b.note,
      serviceId: b.service.id,
      serviceTitle: b.service.title,
      shopId: b.service.shopId,
      shopName: b.service.shop.name,
      customerName: b.customer.fullName || "Khách hàng",
      customerPhone: b.customer.phone || "---",
      cleanerId: b.cleanerId,
      cleanerName: "cleaner" in b && b.cleaner ? b.cleaner.fullName || "Nhân viên" : null,
    });

    return NextResponse.json({
      success: true,
      weekStart: startOfWeek.toISOString(),
      weekEnd: endOfWeek.toISOString(),
      employees: employees.map((e) => ({
        id: e.id,
        fullName: e.fullName || "Nhân viên",
        phone: e.phone,
        role: e.role,
        shopId: e.shopId,
        shopName: e.shop?.name || "---",
      })),
      bookings: bookings.map(formatBooking),
      unassignedBookings: unassignedBookings.map(formatBooking),
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Lỗi tải lịch làm việc";
    return NextResponse.json({ success: false, message: msg }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const actor = await getScheduleActor(req);
    if (!actor) {
      return NextResponse.json({ success: false, message: "Không có quyền cập nhật lịch" }, { status: 403 });
    }

    const body = await req.json();
    const { bookingId, cleanerId, scheduledDate, status } = body;

    const id = Number(bookingId);
    if (!id) {
      return NextResponse.json({ success: false, message: "Thiếu mã đơn hàng" }, { status: 400 });
    }

    const existing = await prisma.booking.findUnique({
      where: { id },
      include: { service: { select: { shopId: true } } },
    });

    if (!existing) {
      return NextResponse.json({ success: false, message: "Không tìm thấy đơn hàng" }, { status: 404 });
    }

    if (actor.role === Role.PROVIDER) {
      const owned = actor.shops.map((s) => s.id);
      if (actor.shopId && !owned.includes(actor.shopId)) owned.push(actor.shopId);
      if (!owned.includes(existing.service.shopId)) {
        return NextResponse.json({ success: false, message: "Không có quyền điều phối đơn của công ty khác" }, { status: 403 });
      }
      if (cleanerId) {
        const targetCleaner = await prisma.user.findUnique({
          where: { id: Number(cleanerId) },
          select: { id: true, shopId: true, isActive: true },
        });
        if (!targetCleaner || !targetCleaner.isActive || targetCleaner.shopId !== existing.service.shopId) {
          return NextResponse.json(
            { success: false, message: "Bạn chỉ có thể chọn nhân viên thuộc công ty của mình." },
            { status: 403 }
          );
        }
      }
    } else if (cleanerId !== undefined) {
      return NextResponse.json(
        {
          success: false,
          message: "Admin không có quyền điều phối nhân viên của công ty. Chỉ công ty cung cấp mới được phân công nhân viên.",
        },
        { status: 403 }
      );
    }

    const updateData: Record<string, unknown> = {};
    if (cleanerId !== undefined) {
      updateData.cleanerId = cleanerId ? Number(cleanerId) : null;
      if (cleanerId && existing.status === BookingStatus.PENDING && !status) {
        updateData.status = BookingStatus.CONFIRMED;
      }
    }
    if (scheduledDate) {
      updateData.scheduledDate = new Date(scheduledDate);
    }
    if (status && Object.values(BookingStatus).includes(status as BookingStatus)) {
      updateData.status = status as BookingStatus;
    }

    const updated = await prisma.booking.update({
      where: { id },
      data: updateData,
    });

    return NextResponse.json({
      success: true,
      message: "Cập nhật lịch phân công thành công!",
      booking: {
        id: updated.id,
        cleanerId: updated.cleanerId,
        status: updated.status,
        scheduledDate: updated.scheduledDate.toISOString(),
      },
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Lỗi cập nhật lịch";
    return NextResponse.json({ success: false, message: msg }, { status: 500 });
  }
}
