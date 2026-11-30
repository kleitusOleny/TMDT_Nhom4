import { NextRequest, NextResponse } from "next/server";
import prisma from "@/src/lib/prisma";
import { getChatUser } from "@/src/lib/chat-auth";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getChatUser(req);
    if (!user) {
      return NextResponse.json({ success: false, message: "Chưa đăng nhập" }, { status: 401 });
    }

    const { id } = await context.params;
    const conversationId = Number(id);
    if (!conversationId) {
      return NextResponse.json({ success: false, message: "ID hội thoại không hợp lệ" }, { status: 400 });
    }

    const conversation = await prisma.conversation.findFirst({
      where: {
        id: conversationId,
        participants: { some: { id: user.id } },
      },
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
            scheduledDate: true,
            totalPrice: true,
            address: true,
            note: true,
            service: {
              select: {
                title: true,
                shop: { select: { name: true } },
              },
            },
            customer: { select: { fullName: true } },
            cleaner: { select: { fullName: true } },
          },
        },
        report: {
          select: {
            id: true,
            type: true,
            status: true,
            reason: true,
            adminNote: true,
            createdAt: true,
            reporter: { select: { fullName: true } },
          },
        },
        messages: {
          orderBy: { createdAt: "asc" },
          include: {
            sender: {
              select: { id: true, fullName: true, role: true },
            },
          },
        },
      },
    });

    if (!conversation) {
      return NextResponse.json(
        { success: false, message: "Không tìm thấy cuộc trò chuyện" },
        { status: 404 }
      );
    }

    // Đánh dấu đã đọc các tin nhắn từ đối phương
    await prisma.message.updateMany({
      where: {
        conversationId,
        senderId: { not: user.id },
        isRead: false,
      },
      data: { isRead: true },
    });

    const peer =
      conversation.participants.find((p) => p.id !== user.id) ||
      conversation.participants[0];

    return NextResponse.json({
      success: true,
      conversation: {
        id: conversation.id,
        contextLabel: conversation.contextLabel,
        booking: conversation.booking
          ? {
              id: conversation.booking.id,
              bookingCode: conversation.booking.bookingCode,
              status: conversation.booking.status,
              scheduledDate: conversation.booking.scheduledDate.toISOString(),
              totalPrice: Number(conversation.booking.totalPrice),
              address: conversation.booking.address,
              note: conversation.booking.note,
              serviceTitle: conversation.booking.service.title,
              shopName: conversation.booking.service.shop.name,
              customerName: conversation.booking.customer.fullName || "Khách hàng",
              cleanerName: conversation.booking.cleaner?.fullName || null,
            }
          : null,
        report: conversation.report
          ? {
              id: conversation.report.id,
              type: conversation.report.type,
              status: conversation.report.status,
              reason: conversation.report.reason,
              adminNote: conversation.report.adminNote,
              createdAt: conversation.report.createdAt.toISOString(),
              reporterName: conversation.report.reporter.fullName || "Người dùng",
            }
          : null,
        peer: peer
          ? {
              id: peer.id,
              fullName: peer.fullName || peer.email || `User #${peer.id}`,
              role: peer.role,
              phone: peer.phone,
            }
          : null,
      },
      messages: conversation.messages.map((m) => ({
        id: m.id,
        content: m.content,
        senderId: m.senderId,
        senderName: m.sender.fullName || "Người dùng",
        senderRole: m.sender.role,
        isRead: m.isRead,
        createdAt: m.createdAt.toISOString(),
      })),
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Lỗi tải tin nhắn";
    return NextResponse.json({ success: false, message: msg }, { status: 500 });
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getChatUser(req);
    if (!user) {
      return NextResponse.json({ success: false, message: "Chưa đăng nhập" }, { status: 401 });
    }

    const { id } = await context.params;
    const conversationId = Number(id);
    if (!conversationId) {
      return NextResponse.json({ success: false, message: "ID hội thoại không hợp lệ" }, { status: 400 });
    }

    const body = await req.json();
    const content = String(body?.content || "").trim();
    if (!content) {
      return NextResponse.json(
        { success: false, message: "Nội dung tin nhắn không được để trống" },
        { status: 400 }
      );
    }

    const conversation = await prisma.conversation.findFirst({
      where: {
        id: conversationId,
        participants: { some: { id: user.id } },
      },
      select: { id: true },
    });

    if (!conversation) {
      return NextResponse.json(
        { success: false, message: "Bạn không có quyền gửi tin nhắn vào hội thoại này" },
        { status: 403 }
      );
    }

    const [created] = await Promise.all([
      prisma.message.create({
        data: {
          conversationId,
          senderId: user.id,
          content,
        },
        include: {
          sender: { select: { id: true, fullName: true, role: true } },
        },
      }),
      prisma.conversation.update({
        where: { id: conversationId },
        data: { updatedAt: new Date() },
      }),
    ]);

    return NextResponse.json({
      success: true,
      message: {
        id: created.id,
        content: created.content,
        senderId: created.senderId,
        senderName: created.sender.fullName || "Bạn",
        senderRole: created.sender.role,
        isRead: created.isRead,
        createdAt: created.createdAt.toISOString(),
      },
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Lỗi gửi tin nhắn";
    return NextResponse.json({ success: false, message: msg }, { status: 500 });
  }
}
