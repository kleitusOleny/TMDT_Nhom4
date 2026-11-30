import { NextRequest, NextResponse } from "next/server";
import prisma from "@/src/lib/prisma";
import {
  BookingStatus,
  Role,
  WithdrawalStatus,
} from "@/src/generated/prisma/client";
import { getServerSession } from "next-auth";
import { authOptions } from "@/src/app/api/auth/[...nextauth]/route";

const COMMISSION_RATE = 0.15;

async function getFinanceActor(req: NextRequest) {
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
    (actor.role !== Role.ADMIN &&
      actor.role !== Role.STAFF &&
      actor.role !== Role.PROVIDER)
  ) {
    return null;
  }

  return actor;
}

function getOwnedShopIds(
  actor: NonNullable<Awaited<ReturnType<typeof getFinanceActor>>>
): number[] {
  const owned = actor.shops.map((s) => s.id);
  if (actor.shopId && !owned.includes(actor.shopId)) {
    owned.push(actor.shopId);
  }
  return owned;
}

async function computeShopWalletSummary(shopId: number) {
  const [completedBookings, withdrawals] = await Promise.all([
    prisma.booking.findMany({
      where: {
        status: BookingStatus.COMPLETED,
        service: { shopId },
      },
      select: {
        totalPrice: true,
        payment: { select: { method: true } },
      },
    }),
    prisma.withdrawalRequest.findMany({
      where: { shopId },
      select: { amount: true, status: true },
    }),
  ]);

  let grossRevenue = 0;
  let onlineGross = 0;
  let onlineNet = 0;
  let cashGross = 0;
  let cashCommissionOwed = 0;
  let platformFee = 0;

  for (const b of completedBookings) {
    const amt = Number(b.totalPrice);
    const fee = Math.round(amt * COMMISSION_RATE);
    const isCash = (b.payment?.method || "CASH") === "CASH";
    grossRevenue += amt;
    platformFee += fee;
    if (isCash) {
      cashGross += amt;
      cashCommissionOwed += fee;
    } else {
      onlineGross += amt;
      onlineNet += amt - fee;
    }
  }

  let withdrawnCompleted = 0;
  let pendingWithdrawal = 0;
  for (const w of withdrawals) {
    const amt = Number(w.amount);
    if (
      w.status === WithdrawalStatus.COMPLETED ||
      w.status === WithdrawalStatus.APPROVED
    ) {
      withdrawnCompleted += amt;
    } else if (w.status === WithdrawalStatus.PENDING) {
      pendingWithdrawal += amt;
    }
  }

  const rawBalance =
    onlineNet - cashCommissionOwed - withdrawnCompleted - pendingWithdrawal;
  const availableBalance = Math.max(0, rawBalance);
  const commissionDebt = rawBalance < 0 ? Math.abs(rawBalance) : 0;

  return {
    completedOrders: completedBookings.length,
    grossRevenue,
    onlineGross,
    onlineNet,
    cashGross,
    cashCommissionOwed,
    platformFee,
    withdrawnCompleted,
    pendingWithdrawal,
    availableBalance,
    commissionDebt,
  };
}

export async function GET(req: NextRequest) {
  try {
    const actor = await getFinanceActor(req);
    if (!actor) {
      return NextResponse.json(
        { success: false, message: "Bạn không có quyền truy cập tài chính" },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const shopIdParam = searchParams.get("shopId");

    let targetShopId: number | null = null;
    if (actor.role === Role.PROVIDER) {
      const owned = getOwnedShopIds(actor);
      const reqShopId = shopIdParam ? Number(shopIdParam) : null;
      targetShopId =
        reqShopId && owned.includes(reqShopId) ? reqShopId : owned[0] || null;
      if (!targetShopId) {
        return NextResponse.json({
          success: true,
          summary: {
            totalGrossRevenue: 0,
            onlineGross: 0,
            onlineNet: 0,
            cashGross: 0,
            cashCommissionOwed: 0,
            platformCommission: 0,
            totalSellerNet: 0,
            totalWithdrawnCompleted: 0,
            totalPendingWithdrawal: 0,
            availableBalance: 0,
            commissionDebt: 0,
          },
          shopBreakdown: [],
          withdrawals: [],
          settlements: [],
        });
      }
    } else if (shopIdParam && shopIdParam !== "ALL") {
      const parsed = Number(shopIdParam);
      if (!isNaN(parsed) && parsed > 0) targetShopId = parsed;
    }

    const bookingWhere = {
      status: BookingStatus.COMPLETED,
      ...(targetShopId ? { service: { shopId: targetShopId } } : {}),
    };

    const withdrawalWhere = targetShopId ? { shopId: targetShopId } : {};

    const [completedBookings, withdrawals, shops] = await Promise.all([
      prisma.booking.findMany({
        where: bookingWhere,
        orderBy: { updatedAt: "desc" },
        include: {
          service: {
            select: {
              id: true,
              title: true,
              shopId: true,
              shop: { select: { id: true, name: true } },
            },
          },
          customer: { select: { fullName: true } },
          payment: { select: { method: true } },
        },
      }),
      prisma.withdrawalRequest.findMany({
        where: withdrawalWhere,
        orderBy: { createdAt: "desc" },
        include: {
          shop: { select: { id: true, name: true } },
          requestedBy: { select: { fullName: true, email: true } },
          processedBy: { select: { fullName: true } },
        },
      }),
      prisma.shop.findMany({
        where: targetShopId ? { id: targetShopId } : {},
        select: { id: true, name: true },
        orderBy: { name: "asc" },
      }),
    ]);

    // Tính tổng & phân rã theo từng Shop
    const shopStatsMap = new Map<
      number,
      {
        shopId: number;
        shopName: string;
        completedOrders: number;
        grossRevenue: number;
        onlineGross: number;
        onlineNet: number;
        cashGross: number;
        cashCommissionOwed: number;
        platformFee: number;
        netEarnings: number;
        withdrawnTotal: number;
        pendingWithdrawal: number;
        availableBalance: number;
        commissionDebt: number;
      }
    >();

    for (const s of shops) {
      shopStatsMap.set(s.id, {
        shopId: s.id,
        shopName: s.name,
        completedOrders: 0,
        grossRevenue: 0,
        onlineGross: 0,
        onlineNet: 0,
        cashGross: 0,
        cashCommissionOwed: 0,
        platformFee: 0,
        netEarnings: 0,
        withdrawnTotal: 0,
        pendingWithdrawal: 0,
        availableBalance: 0,
        commissionDebt: 0,
      });
    }

    let totalGrossRevenue = 0;
    let onlineGross = 0;
    let onlineNet = 0;
    let cashGross = 0;
    let cashCommissionOwed = 0;
    let platformCommission = 0;
    let totalSellerNet = 0;

    const settlements = completedBookings.map((b) => {
      const gross = Number(b.totalPrice);
      const fee = Math.round(gross * COMMISSION_RATE);
      const net = gross - fee;
      const paymentMethod = b.payment?.method || "CASH";
      const isCash = paymentMethod === "CASH";

      totalGrossRevenue += gross;
      platformCommission += fee;
      totalSellerNet += net;

      if (isCash) {
        cashGross += gross;
        cashCommissionOwed += fee;
      } else {
        onlineGross += gross;
        onlineNet += net;
      }

      const sStat = shopStatsMap.get(b.service.shopId);
      if (sStat) {
        sStat.completedOrders += 1;
        sStat.grossRevenue += gross;
        sStat.platformFee += fee;
        sStat.netEarnings += net;
        if (isCash) {
          sStat.cashGross += gross;
          sStat.cashCommissionOwed += fee;
        } else {
          sStat.onlineGross += gross;
          sStat.onlineNet += net;
        }
      }

      return {
        id: b.id,
        bookingCode: b.bookingCode,
        serviceTitle: b.service.title,
        shopId: b.service.shopId,
        shopName: b.service.shop.name,
        customerName: b.customer.fullName || "Khách hàng",
        grossAmount: gross,
        commissionFee: fee,
        netAmount: net,
        walletDelta: isCash ? -fee : net,
        paymentMethod,
        isCash,
        settledAt: b.updatedAt.toISOString(),
      };
    });

    let totalWithdrawnCompleted = 0;
    let totalPendingWithdrawal = 0;

    for (const w of withdrawals) {
      const amt = Number(w.amount);
      const sStat = shopStatsMap.get(w.shopId);
      if (
        w.status === WithdrawalStatus.COMPLETED ||
        w.status === WithdrawalStatus.APPROVED
      ) {
        totalWithdrawnCompleted += amt;
        if (sStat) sStat.withdrawnTotal += amt;
      } else if (w.status === WithdrawalStatus.PENDING) {
        totalPendingWithdrawal += amt;
        if (sStat) sStat.pendingWithdrawal += amt;
      }
    }

    for (const sStat of shopStatsMap.values()) {
      const raw =
        sStat.onlineNet -
        sStat.cashCommissionOwed -
        sStat.withdrawnTotal -
        sStat.pendingWithdrawal;
      sStat.availableBalance = Math.max(0, raw);
      sStat.commissionDebt = raw < 0 ? Math.abs(raw) : 0;
    }

    const rawTotalBalance =
      onlineNet -
      cashCommissionOwed -
      totalWithdrawnCompleted -
      totalPendingWithdrawal;
    const availableBalance = Math.max(0, rawTotalBalance);
    const commissionDebt = rawTotalBalance < 0 ? Math.abs(rawTotalBalance) : 0;

    return NextResponse.json({
      success: true,
      summary: {
        totalGrossRevenue,
        onlineGross,
        onlineNet,
        cashGross,
        cashCommissionOwed,
        platformCommission,
        totalSellerNet,
        totalWithdrawnCompleted,
        totalPendingWithdrawal,
        availableBalance,
        commissionDebt,
      },
      shopBreakdown: Array.from(shopStatsMap.values()).sort(
        (a, b) => b.grossRevenue - a.grossRevenue
      ),
      withdrawals: withdrawals.map((w) => ({
        id: w.id,
        requestCode: w.requestCode,
        shopId: w.shopId,
        shopName: w.shop.name,
        requestedByName:
          w.requestedBy.fullName || w.requestedBy.email || "Nhà cung cấp",
        amount: Number(w.amount),
        bankName: w.bankName,
        bankAccount: w.bankAccount,
        accountHolder: w.accountHolder,
        note: w.note,
        status: w.status,
        adminNote: w.adminNote,
        processedByName: w.processedBy?.fullName || null,
        processedAt: w.processedAt ? w.processedAt.toISOString() : null,
        createdAt: w.createdAt.toISOString(),
      })),
      settlements: settlements.slice(0, 50),
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Lỗi tải dữ liệu tài chính";
    return NextResponse.json({ success: false, message: msg }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const actor = await getFinanceActor(req);
    if (!actor || actor.role !== Role.PROVIDER) {
      return NextResponse.json(
        {
          success: false,
          message: "Chỉ nhà cung cấp mới có quyền tạo yêu cầu rút tiền.",
        },
        { status: 403 }
      );
    }

    const body = await req.json();
    const { shopId, amount, bankName, bankAccount, accountHolder, note } = body;

    const owned = getOwnedShopIds(actor);
    const targetShopId = shopId ? Number(shopId) : owned[0];
    if (!targetShopId || !owned.includes(targetShopId)) {
      return NextResponse.json(
        { success: false, message: "Cửa hàng không hợp lệ" },
        { status: 403 }
      );
    }

    const parsedAmount = Number(amount);
    if (isNaN(parsedAmount) || parsedAmount < 50000) {
      return NextResponse.json(
        { success: false, message: "Số tiền rút tối thiểu là 50.000đ" },
        { status: 400 }
      );
    }

    if (
      !String(bankName || "").trim() ||
      !String(bankAccount || "").trim() ||
      !String(accountHolder || "").trim()
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Vui lòng điền đầy đủ thông tin ngân hàng nhận tiền",
        },
        { status: 400 }
      );
    }

    const wallet = await computeShopWalletSummary(targetShopId);
    if (parsedAmount > wallet.availableBalance) {
      return NextResponse.json(
        {
          success: false,
          message: `Số tiền yêu cầu vượt quá số dư khả dụng (${wallet.availableBalance.toLocaleString("vi-VN")}đ)`,
        },
        { status: 400 }
      );
    }

    const requestCode = `WD-${Date.now().toString().slice(-6)}-${Math.floor(
      10 + Math.random() * 89
    )}`;

    const created = await prisma.withdrawalRequest.create({
      data: {
        requestCode,
        shopId: targetShopId,
        requestedById: actor.id,
        amount: parsedAmount,
        bankName: String(bankName).trim(),
        bankAccount: String(bankAccount).trim(),
        accountHolder: String(accountHolder).trim(),
        note: note ? String(note).trim() : null,
        status: WithdrawalStatus.PENDING,
      },
    });

    return NextResponse.json({
      success: true,
      message: `Đã gửi yêu cầu rút tiền #${created.requestCode} thành công!`,
      withdrawal: {
        id: created.id,
        requestCode: created.requestCode,
        amount: Number(created.amount),
        status: created.status,
      },
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Lỗi tạo yêu cầu rút tiền";
    return NextResponse.json({ success: false, message: msg }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const actor = await getFinanceActor(req);
    if (!actor || (actor.role !== Role.ADMIN && actor.role !== Role.STAFF)) {
      return NextResponse.json(
        {
          success: false,
          message: "Chỉ quản trị viên mới có quyền duyệt yêu cầu rút tiền.",
        },
        { status: 403 }
      );
    }

    const body = await req.json();
    const { withdrawalId, status, adminNote } = body;

    const id = Number(withdrawalId);
    if (
      !id ||
      !Object.values(WithdrawalStatus).includes(status as WithdrawalStatus)
    ) {
      return NextResponse.json(
        { success: false, message: "Dữ liệu cập nhật không hợp lệ" },
        { status: 400 }
      );
    }

    const existing = await prisma.withdrawalRequest.findUnique({
      where: { id },
    });
    if (!existing) {
      return NextResponse.json(
        { success: false, message: "Không tìm thấy yêu cầu rút tiền" },
        { status: 404 }
      );
    }

    if (
      existing.status === WithdrawalStatus.COMPLETED ||
      existing.status === WithdrawalStatus.REJECTED
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Yêu cầu này đã được xử lý hoàn tất trước đó.",
        },
        { status: 400 }
      );
    }

    const updated = await prisma.withdrawalRequest.update({
      where: { id },
      data: {
        status: status as WithdrawalStatus,
        adminNote: adminNote ? String(adminNote).trim() : existing.adminNote,
        processedById: actor.id,
        processedAt: new Date(),
      },
    });

    return NextResponse.json({
      success: true,
      message: "Đã cập nhật trạng thái yêu cầu rút tiền!",
      withdrawal: {
        id: updated.id,
        status: updated.status,
      },
    });
  } catch (err: unknown) {
    const msg =
      err instanceof Error ? err.message : "Lỗi cập nhật yêu cầu rút tiền";
    return NextResponse.json({ success: false, message: msg }, { status: 500 });
  }
}
