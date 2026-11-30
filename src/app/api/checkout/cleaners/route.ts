import { NextRequest, NextResponse } from "next/server";
import prisma from "@/src/lib/prisma";
import { BookingStatus, Role } from "@/src/generated/prisma/client";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const serviceIdsRaw = searchParams.get("serviceIds") || "";
    const dateStr = searchParams.get("date") || ""; // YYYY-MM-DD
    const timeStr = searchParams.get("time") || ""; // HH:mm

    const serviceIds = serviceIdsRaw
      .split(",")
      .map((s) => Number(s.trim()))
      .filter((n) => !isNaN(n) && n > 0);

    let shopIds: number[] = [];
    if (serviceIds.length > 0) {
      const services = await prisma.dichVu.findMany({
        where: { id: { in: serviceIds } },
        select: { shopId: true },
      });
      shopIds = Array.from(new Set(services.map((s) => s.shopId)));
    }

    const whereEmployee: Record<string, unknown> = {
      isActive: true,
      role: { in: [Role.CLEANER, Role.STAFF] },
      shopId: shopIds.length > 0 ? { in: shopIds } : { not: null },
    };

    const employees = await prisma.user.findMany({
      where: whereEmployee,
      orderBy: { id: "asc" },
      select: {
        id: true,
        fullName: true,
        phone: true,
        image: true,
        role: true,
        shopId: true,
        shop: {
          select: { id: true, name: true },
        },
        cleanerBookings: {
          select: {
            id: true,
            scheduledDate: true,
            status: true,
            review: {
              select: { rating: true },
            },
          },
        },
      },
    });

    // Tính khung giờ người dùng muốn đặt (phút trong ngày)
    let targetMinutes: number | null = null;
    if (timeStr && /^\d{2}:\d{2}$/.test(timeStr)) {
      const [hh, mm] = timeStr.split(":").map(Number);
      targetMinutes = hh * 60 + mm;
    }

    const formatted = employees.map((emp) => {
      const completed = emp.cleanerBookings.filter((b) => b.status === BookingStatus.COMPLETED);
      const reviews = emp.cleanerBookings.map((b) => b.review).filter((r): r is { rating: number } => r !== null);
      const avgRating =
        reviews.length > 0
          ? Number((reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length).toFixed(1))
          : 5.0;

      // Tìm các lịch bận trong ngày dateStr
      const busySlots: string[] = [];
      let isBusyAtTime = false;

      if (dateStr) {
        for (const b of emp.cleanerBookings) {
          if (b.status === BookingStatus.CANCELLED || b.status === BookingStatus.COMPLETED) continue;
          const bDate = new Date(b.scheduledDate);
          const bDateStr = `${bDate.getFullYear()}-${String(bDate.getMonth() + 1).padStart(2, "0")}-${String(bDate.getDate()).padStart(2, "0")}`;
          if (bDateStr === dateStr) {
            const hh = String(bDate.getHours()).padStart(2, "0");
            const mm = String(bDate.getMinutes()).padStart(2, "0");
            busySlots.push(`${hh}:${mm}`);

            if (targetMinutes !== null) {
              const bMinutes = bDate.getHours() * 60 + bDate.getMinutes();
              if (Math.abs(bMinutes - targetMinutes) < 120) {
                isBusyAtTime = true;
              }
            }
          }
        }
      }

      return {
        id: emp.id,
        fullName: emp.fullName || "Nhân viên CleanMate",
        phone: emp.phone,
        image: emp.image,
        role: emp.role,
        shopId: emp.shopId,
        shopName: emp.shop?.name || "CleanMate Partner",
        completedJobs: completed.length,
        totalReviews: reviews.length,
        averageRating: avgRating,
        busySlots,
        isBusyAtTime,
      };
    });

    // Ưu tiên người rảnh trước, rồi theo rating cao và kinh nghiệm
    formatted.sort((a, b) => {
      if (a.isBusyAtTime !== b.isBusyAtTime) return a.isBusyAtTime ? 1 : -1;
      if (b.averageRating !== a.averageRating) return b.averageRating - a.averageRating;
      return b.completedJobs - a.completedJobs;
    });

    return NextResponse.json({
      success: true,
      cleaners: formatted,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Lỗi tải danh sách nhân viên";
    return NextResponse.json({ success: false, message: msg }, { status: 500 });
  }
}
