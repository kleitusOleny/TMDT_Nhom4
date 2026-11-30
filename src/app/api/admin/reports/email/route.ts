import { NextRequest, NextResponse } from "next/server";
import prisma from "@/src/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/src/app/api/auth/[...nextauth]/route";
import { sendReportNoticeEmail } from "@/src/lib/mailer";

async function getAdminActor(req: NextRequest) {
  let userId: number | null = null;
  const sessionCookie = req.cookies.get("cleanmate_session")?.value;
  if (sessionCookie) {
    const parsed = parseInt(sessionCookie, 10);
    if (!isNaN(parsed)) userId = parsed;
  }
  if (!userId) {
    const session = await getServerSession(authOptions);
    if (session?.user?.id) {
      const parsed = parseInt(session.user.id, 10);
      if (!isNaN(parsed)) userId = parsed;
    } else if (session?.user?.email) {
      const u = await prisma.user.findUnique({
        where: { email: session.user.email },
        select: { id: true, role: true },
      });
      if (u) return u;
    }
  }
  if (!userId) return null;
  return prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, role: true },
  });
}

export async function POST(req: NextRequest) {
  try {
    const actor = await getAdminActor(req);
    if (!actor || (actor.role !== "ADMIN" && actor.role !== "STAFF")) {
      return NextResponse.json(
        { success: false, message: "Chỉ Admin mới có quyền gửi email xử lý báo cáo" },
        { status: 403 }
      );
    }

    const body = await req.json();
    const { reportId, toEmail, recipientName, subject, message } = body;

    if (!toEmail || !String(toEmail).includes("@")) {
      return NextResponse.json(
        { success: false, message: "Địa chỉ email người nhận không hợp lệ" },
        { status: 400 }
      );
    }

    if (!String(subject || "").trim() || !String(message || "").trim()) {
      return NextResponse.json(
        { success: false, message: "Vui lòng nhập đầy đủ tiêu đề và nội dung email" },
        { status: 400 }
      );
    }

    const report = await prisma.report.findUnique({
      where: { id: Number(reportId) },
      select: { id: true, type: true },
    });
    if (!report) {
      return NextResponse.json(
        { success: false, message: "Không tìm thấy báo cáo" },
        { status: 404 }
      );
    }

    const sent = await sendReportNoticeEmail({
      toEmail: String(toEmail).trim(),
      recipientName: recipientName ? String(recipientName).trim() : undefined,
      reportId: report.id,
      reportTitle: `Báo cáo ${report.type}`,
      subject: String(subject).trim(),
      message: String(message).trim(),
    });

    return NextResponse.json({
      success: true,
      sentViaSmtp: sent,
      message: sent
        ? `Đã gửi email thông báo tới ${toEmail} thành công!`
        : `Đã ghi nhận gửi email tới ${toEmail} (chế độ dev/SMTP chưa cấu hình).`,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Lỗi gửi email";
    return NextResponse.json({ success: false, message: msg }, { status: 500 });
  }
}
