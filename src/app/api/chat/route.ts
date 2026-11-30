import { NextRequest, NextResponse } from "next/server";
import prisma from "@/src/lib/prisma";
import { Role } from "@/src/generated/prisma/client";
import { getChatUser } from "@/src/lib/chat-auth";
import { parseReportReason } from "@/src/lib/report-utils";

export interface ChatContactOption {
  key: string;
  type: "BOOKING" | "REPORT" | "PROVIDER_CLEANER";
  title: string;
  subtitle: string;
  targetUserId: number;
  targetName: string;
  targetRole: string;
  bookingId?: number;
  reportId?: number;
}

export async function GET(req: NextRequest) {
  try {
    const user = await getChatUser(req);
    if (!user) {
      return NextResponse.json(
        { success: false, message: "Vui lòng đăng nhập để sử dụng tính năng chat" },
        { status: 401 }
      );
    }

    // 1. Lấy tất cả cuộc trò chuyện user đang tham gia
    const conversations = await prisma.conversation.findMany({
      where: {
        participants: { some: { id: user.id } },
      },
      orderBy: { updatedAt: "desc" },
      include: {
        participants: {
          select: {
            id: true,
            fullName: true,
            role: true,
            image: true,
            phone: true,
            email: true,
          },
        },
        booking: {
          select: {
            id: true,
            bookingCode: true,
            status: true,
            service: { select: { title: true } },
          },
        },
        report: {
          select: {
            id: true,
            type: true,
            status: true,
            reason: true,
          },
        },
        messages: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: {
            id: true,
            content: true,
            senderId: true,
            createdAt: true,
            isRead: true,
          },
        },
        _count: {
          select: {
            messages: {
              where: {
                senderId: { not: user.id },
                isRead: false,
              },
            },
          },
        },
      },
    });

    // 2. Tạo danh sách liên hệ hợp lệ theo 3 quy tắc
    const availableContacts: ChatContactOption[] = [];

    // Quy tắc 1: User <-> Admin nếu có đơn khiếu nại (Report)
    if (user.role === Role.ADMIN || user.role === Role.STAFF) {
      const reports = await prisma.report.findMany({
        orderBy: { createdAt: "desc" },
        take: 40,
        include: {
          reporter: { select: { id: true, fullName: true, role: true, email: true } },
        },
      });
      for (const rep of reports) {
        if (rep.reporterId === user.id) continue;
        const parsedReason = parseReportReason(rep.reason);
        availableContacts.push({
          key: `REPORT-${rep.id}-${rep.reporterId}`,
          type: "REPORT",
          title: rep.reporter.fullName || rep.reporter.email || `User #${rep.reporterId}`,
          subtitle: `Khiếu nại #${rep.id} (${rep.status}) • ${parsedReason.title}`,
          targetUserId: rep.reporterId,
          targetName: rep.reporter.fullName || "Người dùng",
          targetRole: rep.reporter.role,
          reportId: rep.id,
        });
      }
    } else {
      const userReports = await prisma.report.findMany({
        where: {
          OR: [{ reporterId: user.id }, { reportedUserId: user.id }],
        },
        orderBy: { createdAt: "desc" },
        take: 20,
      });

      if (userReports.length > 0) {
        const primaryAdmin = await prisma.user.findFirst({
          where: { role: Role.ADMIN, isActive: true },
          orderBy: { id: "asc" },
          select: { id: true, fullName: true, role: true },
        });
        if (primaryAdmin) {
          for (const rep of userReports) {
            const parsedReason = parseReportReason(rep.reason);
            availableContacts.push({
              key: `REPORT-${rep.id}-${primaryAdmin.id}`,
              type: "REPORT",
              title: primaryAdmin.fullName || "Quản trị viên CleanMate",
              subtitle: `Khiếu nại #${rep.id} (${rep.status}) • ${parsedReason.title}`,
              targetUserId: primaryAdmin.id,
              targetName: primaryAdmin.fullName || "Admin",
              targetRole: "ADMIN",
              reportId: rep.id,
            });
          }
        }
      }
    }

    // Quy tắc 2: User (Customer) <-> Người dọn dẹp (Cleaner) nếu có đơn hàng
    if (user.role === Role.CUSTOMER) {
      const customerBookings = await prisma.booking.findMany({
        where: {
          customerId: user.id,
          cleanerId: { not: null },
        },
        orderBy: { scheduledDate: "desc" },
        take: 30,
        include: {
          service: { select: { title: true } },
          cleaner: { select: { id: true, fullName: true, role: true, phone: true } },
        },
      });
      for (const b of customerBookings) {
        if (!b.cleaner) continue;
        availableContacts.push({
          key: `BOOKING-${b.id}`,
          type: "BOOKING",
          title: b.cleaner.fullName || "Nhân viên dọn dẹp",
          subtitle: `Đơn #${b.bookingCode} • ${b.service.title}`,
          targetUserId: b.cleaner.id,
          targetName: b.cleaner.fullName || "Nhân viên",
          targetRole: b.cleaner.role,
          bookingId: b.id,
        });
      }
    } else if (user.role === Role.CLEANER) {
      const cleanerBookings = await prisma.booking.findMany({
        where: {
          cleanerId: user.id,
        },
        orderBy: { scheduledDate: "desc" },
        take: 30,
        include: {
          service: { select: { title: true } },
          customer: { select: { id: true, fullName: true, role: true, phone: true } },
        },
      });
      for (const b of cleanerBookings) {
        availableContacts.push({
          key: `BOOKING-${b.id}`,
          type: "BOOKING",
          title: b.customer.fullName || "Khách hàng",
          subtitle: `Đơn #${b.bookingCode} • ${b.service.title}`,
          targetUserId: b.customer.id,
          targetName: b.customer.fullName || "Khách hàng",
          targetRole: b.customer.role,
          bookingId: b.id,
        });
      }
    }

    // Quy tắc 3: Provider <-> Cleaner của họ
    if (user.role === Role.PROVIDER) {
      const ownedShopIds = user.shops.map((s) => s.id);
      if (user.shopId && !ownedShopIds.includes(user.shopId)) {
        ownedShopIds.push(user.shopId);
      }
      if (ownedShopIds.length > 0) {
        const staffList = await prisma.user.findMany({
          where: {
            shopId: { in: ownedShopIds },
            role: { in: [Role.CLEANER, Role.STAFF] },
            isActive: true,
          },
          orderBy: { fullName: "asc" },
          select: {
            id: true,
            fullName: true,
            role: true,
            phone: true,
            shop: { select: { name: true } },
          },
        });
        for (const emp of staffList) {
          availableContacts.push({
            key: `PROVIDER_CLEANER-${emp.id}`,
            type: "PROVIDER_CLEANER",
            title: emp.fullName || "Nhân viên",
            subtitle: `Nhân viên công ty • ${emp.shop?.name || "Nội bộ"}`,
            targetUserId: emp.id,
            targetName: emp.fullName || "Nhân viên",
            targetRole: emp.role,
          });
        }
      }
    } else if (
      (user.role === Role.CLEANER || user.role === Role.STAFF) &&
      user.shopId
    ) {
      const shop = await prisma.shop.findUnique({
        where: { id: user.shopId },
        select: {
          name: true,
          owner: { select: { id: true, fullName: true, role: true, isActive: true } },
        },
      });
      if (shop?.owner && shop.owner.isActive && shop.owner.id !== user.id) {
        availableContacts.push({
          key: `PROVIDER_CLEANER-${shop.owner.id}`,
          type: "PROVIDER_CLEANER",
          title: shop.owner.fullName || "Quản lý công ty",
          subtitle: `Nhà cung cấp • ${shop.name}`,
          targetUserId: shop.owner.id,
          targetName: shop.owner.fullName || "Nhà cung cấp",
          targetRole: shop.owner.role,
        });
      }
    }

    return NextResponse.json({
      success: true,
      currentUser: {
        id: user.id,
        fullName: user.fullName || user.email || "Người dùng",
        role: user.role,
        image: user.image,
      },
      conversations: conversations.map((c) => {
        const peer = c.participants.find((p) => p.id !== user.id) || c.participants[0];
        const lastMsg = c.messages[0] || null;
        return {
          id: c.id,
          bookingId: c.bookingId,
          reportId: c.reportId,
          contextLabel: c.contextLabel,
          updatedAt: c.updatedAt.toISOString(),
          peer: peer
            ? {
                id: peer.id,
                fullName: peer.fullName || peer.email || `User #${peer.id}`,
                role: peer.role,
                image: peer.image,
                phone: peer.phone,
              }
            : null,
          booking: c.booking
            ? {
                id: c.booking.id,
                bookingCode: c.booking.bookingCode,
                status: c.booking.status,
                serviceTitle: c.booking.service.title,
              }
            : null,
          report: c.report
            ? {
                id: c.report.id,
                type: c.report.type,
                status: c.report.status,
                reason: c.report.reason,
              }
            : null,
          lastMessage: lastMsg
            ? {
                content: lastMsg.content,
                senderId: lastMsg.senderId,
                createdAt: lastMsg.createdAt.toISOString(),
              }
            : null,
          unreadCount: c._count.messages,
        };
      }),
      availableContacts,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Lỗi tải danh sách chat";
    return NextResponse.json({ success: false, message: msg }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getChatUser(req);
    if (!user) {
      return NextResponse.json(
        { success: false, message: "Vui lòng đăng nhập" },
        { status: 401 }
      );
    }

    const body = await req.json();
    const { type, bookingId, reportId, targetUserId } = body as {
      type: "BOOKING" | "REPORT" | "PROVIDER_CLEANER";
      bookingId?: number;
      reportId?: number;
      targetUserId?: number;
    };

    if (type === "BOOKING") {
      const bId = Number(bookingId);
      if (!bId) {
        return NextResponse.json({ success: false, message: "Thiếu mã đơn hàng" }, { status: 400 });
      }
      const booking = await prisma.booking.findUnique({
        where: { id: bId },
        include: { service: { select: { title: true } } },
      });
      if (!booking || !booking.cleanerId) {
        return NextResponse.json(
          { success: false, message: "Đơn hàng chưa có nhân viên dọn dẹp để trò chuyện." },
          { status: 400 }
        );
      }
      if (user.id !== booking.customerId && user.id !== booking.cleanerId) {
        return NextResponse.json(
          { success: false, message: "Bạn không thuộc đơn hàng này." },
          { status: 403 }
        );
      }

      let conv = await prisma.conversation.findUnique({
        where: { bookingId: booking.id },
      });
      if (!conv) {
        conv = await prisma.conversation.create({
          data: {
            bookingId: booking.id,
            contextLabel: `Đơn #${booking.bookingCode} • ${booking.service.title}`,
            participants: {
              connect: [{ id: booking.customerId }, { id: booking.cleanerId }],
            },
          },
        });
      }
      return NextResponse.json({ success: true, conversationId: conv.id });
    }

    if (type === "REPORT") {
      const rId = Number(reportId);
      if (!rId) {
        return NextResponse.json({ success: false, message: "Thiếu mã khiếu nại" }, { status: 400 });
      }
      const report = await prisma.report.findUnique({
        where: { id: rId },
        include: {
          reportedShop: { select: { ownerId: true } },
        },
      });
      if (!report) {
        return NextResponse.json({ success: false, message: "Không tìm thấy đơn khiếu nại" }, { status: 404 });
      }

      const shopOwnerId = report.reportedShop?.ownerId ?? null;
      const isAdminOrStaff = user.role === Role.ADMIN || user.role === Role.STAFF;
      const isInvolvedUser =
        user.id === report.reporterId ||
        user.id === report.reportedUserId ||
        (shopOwnerId !== null && user.id === shopOwnerId);

      if (!isAdminOrStaff && !isInvolvedUser) {
        return NextResponse.json(
          { success: false, message: "Bạn không có quyền chat về khiếu nại này." },
          { status: 403 }
        );
      }

      let peerId = Number(targetUserId);
      if (isAdminOrStaff) {
        const validTargets = [
          report.reporterId,
          report.reportedUserId,
          shopOwnerId,
        ].filter((id): id is number => id !== null && id !== undefined);
        if (!peerId || !validTargets.includes(peerId)) {
          peerId = report.reporterId;
        }
      } else {
        const admin = await prisma.user.findFirst({
          where: { role: Role.ADMIN, isActive: true },
          orderBy: { id: "asc" },
          select: { id: true },
        });
        if (!admin) {
          return NextResponse.json(
            { success: false, message: "Không tìm thấy quản trị viên trực tuyến." },
            { status: 404 }
          );
        }
        peerId = admin.id;
      }

      const existing = await prisma.conversation.findFirst({
        where: {
          reportId: report.id,
          AND: [
            { participants: { some: { id: user.id } } },
            { participants: { some: { id: peerId } } },
          ],
        },
      });
      if (existing) {
        return NextResponse.json({ success: true, conversationId: existing.id });
      }

      const conv = await prisma.conversation.create({
        data: {
          reportId: report.id,
          contextLabel: `Khiếu nại #${report.id} (${report.status})`,
          participants: {
            connect: [{ id: user.id }, { id: peerId }],
          },
        },
      });
      return NextResponse.json({ success: true, conversationId: conv.id });
    }

    if (type === "PROVIDER_CLEANER") {
      const peerId = Number(targetUserId);
      if (!peerId || peerId === user.id) {
        return NextResponse.json({ success: false, message: "Người nhận không hợp lệ" }, { status: 400 });
      }

      const peer = await prisma.user.findUnique({
        where: { id: peerId },
        select: {
          id: true,
          role: true,
          isActive: true,
          shopId: true,
          shops: { select: { id: true } },
        },
      });
      if (!peer || !peer.isActive) {
        return NextResponse.json({ success: false, message: "Không tìm thấy nhân sự" }, { status: 404 });
      }

      // Kiểm tra quan hệ Provider <-> Cleaner thuộc cùng công ty
      let allowed = false;
      let shopNameLabel = "Nội bộ công ty";

      if (
        user.role === Role.PROVIDER &&
        (peer.role === Role.CLEANER || peer.role === Role.STAFF) &&
        peer.shopId
      ) {
        const owned = user.shops.map((s) => s.id);
        if (user.shopId && !owned.includes(user.shopId)) owned.push(user.shopId);
        if (owned.includes(peer.shopId)) {
          allowed = true;
          const s = user.shops.find((x) => x.id === peer.shopId);
          if (s) shopNameLabel = s.name;
        }
      } else if (
        (user.role === Role.CLEANER || user.role === Role.STAFF) &&
        user.shopId &&
        peer.role === Role.PROVIDER
      ) {
        const shop = await prisma.shop.findUnique({
          where: { id: user.shopId },
          select: { ownerId: true, name: true },
        });
        if (shop && (shop.ownerId === peer.id || peer.shopId === user.shopId)) {
          allowed = true;
          shopNameLabel = shop.name;
        }
      }

      if (!allowed) {
        return NextResponse.json(
          {
            success: false,
            message: "Nhà cung cấp và nhân viên chỉ được chat khi thuộc cùng một công ty.",
          },
          { status: 403 }
        );
      }

      const existing = await prisma.conversation.findFirst({
        where: {
          bookingId: null,
          reportId: null,
          AND: [
            { participants: { some: { id: user.id } } },
            { participants: { some: { id: peer.id } } },
          ],
        },
      });
      if (existing) {
        return NextResponse.json({ success: true, conversationId: existing.id });
      }

      const conv = await prisma.conversation.create({
        data: {
          contextLabel: `Nội bộ • ${shopNameLabel}`,
          participants: {
            connect: [{ id: user.id }, { id: peer.id }],
          },
        },
      });
      return NextResponse.json({ success: true, conversationId: conv.id });
    }

    return NextResponse.json({ success: false, message: "Loại hội thoại không hợp lệ" }, { status: 400 });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Lỗi tạo cuộc trò chuyện";
    return NextResponse.json({ success: false, message: msg }, { status: 500 });
  }
}
