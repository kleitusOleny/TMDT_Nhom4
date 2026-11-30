"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useAdmin } from "../layout";
import { formatDateTimeVN } from "@/src/lib/date-utils";
import {
  ArrowDownToLine,
  Building2,
  CheckCircle2,
  Clock,
  DollarSign,
  Landmark,
  Loader2,
  Receipt,
  Wallet,
  X,
  XCircle,
} from "lucide-react";

interface FinanceSummary {
  totalGrossRevenue: number;
  onlineGross: number;
  onlineNet: number;
  cashGross: number;
  cashCommissionOwed: number;
  platformCommission: number;
  totalSellerNet: number;
  totalWithdrawnCompleted: number;
  totalPendingWithdrawal: number;
  availableBalance: number;
  commissionDebt: number;
}

interface ShopBreakdownItem {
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

interface WithdrawalItem {
  id: number;
  requestCode: string;
  shopId: number;
  shopName: string;
  requestedByName: string;
  amount: number;
  bankName: string;
  bankAccount: string;
  accountHolder: string;
  note: string | null;
  status: "PENDING" | "APPROVED" | "COMPLETED" | "REJECTED";
  adminNote: string | null;
  processedByName: string | null;
  processedAt: string | null;
  createdAt: string;
}

interface SettlementItem {
  id: number;
  bookingCode: string;
  serviceTitle: string;
  shopId: number;
  shopName: string;
  customerName: string;
  grossAmount: number;
  commissionFee: number;
  netAmount: number;
  walletDelta: number;
  paymentMethod: string;
  isCash: boolean;
  settledAt: string;
}

const WITHDRAWAL_STATUS_UI: Record<
  WithdrawalItem["status"],
  { label: string; badge: string }
> = {
  PENDING: {
    label: "Chờ duyệt",
    badge: "bg-amber-50 text-amber-700 border border-amber-200",
  },
  APPROVED: {
    label: "Đã duyệt",
    badge: "bg-blue-50 text-blue-700 border border-blue-200",
  },
  COMPLETED: {
    label: "Đã chuyển khoản",
    badge: "bg-emerald-50 text-emerald-700 border border-emerald-200",
  },
  REJECTED: {
    label: "Từ chối",
    badge: "bg-rose-50 text-rose-700 border border-rose-200",
  },
};

export default function AdminFinancePage() {
  const { viewMode, selectedSellerId, shopsList, showToast, isProviderOnly } =
    useAdmin();
  const isSellerMode = isProviderOnly || viewMode === "SELLER";

  const [adminShopFilter, setAdminShopFilter] = useState<string>("ALL");
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [summary, setSummary] = useState<FinanceSummary>({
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
  });
  const [shopBreakdown, setShopBreakdown] = useState<ShopBreakdownItem[]>([]);
  const [withdrawals, setWithdrawals] = useState<WithdrawalItem[]>([]);
  const [settlements, setSettlements] = useState<SettlementItem[]>([]);
  const [activeTab, setActiveTab] = useState<"withdrawals" | "settlements">(
    "withdrawals"
  );

  // Modal tạo yêu cầu rút tiền (Provider)
  const [withdrawModalOpen, setWithdrawModalOpen] = useState(false);
  const [withdrawAmount, setWithdrawAmount] = useState("");
  const [bankName, setBankName] = useState("");
  const [bankAccount, setBankAccount] = useState("");
  const [accountHolder, setAccountHolder] = useState("");
  const [withdrawNote, setWithdrawNote] = useState("");
  const [submittingWithdraw, setSubmittingWithdraw] = useState(false);

  // Xử lý duyệt/từ chối rút tiền (Admin)
  const [processingId, setProcessingId] = useState<number | null>(null);

  const formatVND = (amount: number | undefined) => {
    if (!amount) return "0 ₫";
    return new Intl.NumberFormat("vi-VN", {
      style: "currency",
      currency: "VND",
    }).format(amount);
  };

  const fetchFinance = useCallback(async () => {
    try {
      setLoading(true);
      setErrorMsg(null);
      const params = new URLSearchParams();
      if (isSellerMode && selectedSellerId) {
        params.set("shopId", String(selectedSellerId));
      } else if (!isSellerMode && adminShopFilter !== "ALL") {
        params.set("shopId", adminShopFilter);
      }

      const res = await fetch(`/api/admin/finance?${params.toString()}`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (json.success) {
        setSummary(json.summary);
        setShopBreakdown(json.shopBreakdown || []);
        setWithdrawals(json.withdrawals || []);
        setSettlements(json.settlements || []);
      } else {
        setErrorMsg(json.message || "Không thể tải dữ liệu tài chính");
      }
    } catch (e) {
      console.error("Lỗi tải dữ liệu tài chính:", e);
      setErrorMsg("Lỗi kết nối máy chủ khi tải dữ liệu tài chính");
    } finally {
      setLoading(false);
    }
  }, [isSellerMode, selectedSellerId, adminShopFilter]);

  useEffect(() => {
    fetchFinance();
  }, [fetchFinance]);

  const handleSubmitWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(withdrawAmount);
    if (isNaN(numericAmount) || numericAmount < 50000) {
      alert("Số tiền rút tối thiểu là 50.000đ");
      return;
    }
    if (numericAmount > summary.availableBalance) {
      alert("Số tiền yêu cầu vượt quá số dư khả dụng!");
      return;
    }

    try {
      setSubmittingWithdraw(true);
      const res = await fetch("/api/admin/finance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          shopId: selectedSellerId,
          amount: numericAmount,
          bankName,
          bankAccount,
          accountHolder,
          note: withdrawNote,
        }),
      });
      const json = await res.json();
      if (json.success) {
        showToast(json.message);
        setWithdrawModalOpen(false);
        setWithdrawAmount("");
        setWithdrawNote("");
        fetchFinance();
      } else {
        alert(json.message || "Không thể gửi yêu cầu rút tiền");
      }
    } catch {
      alert("Lỗi kết nối máy chủ");
    } finally {
      setSubmittingWithdraw(false);
    }
  };

  const handleUpdateWithdrawalStatus = async (
    item: WithdrawalItem,
    nextStatus: "APPROVED" | "COMPLETED" | "REJECTED"
  ) => {
    let adminNote = "";
    if (nextStatus === "REJECTED") {
      const reason = window.prompt(
        `Nhập lý do từ chối yêu cầu #${item.requestCode}:`
      );
      if (reason === null) return;
      adminNote = reason.trim() || "Thông tin tài khoản chưa hợp lệ";
    }

    try {
      setProcessingId(item.id);
      const res = await fetch("/api/admin/finance", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          withdrawalId: item.id,
          status: nextStatus,
          adminNote,
        }),
      });
      const json = await res.json();
      if (json.success) {
        showToast(json.message);
        fetchFinance();
      } else {
        alert(json.message || "Cập nhật thất bại");
      }
    } catch {
      alert("Lỗi kết nối máy chủ");
    } finally {
      setProcessingId(null);
    }
  };

  const pendingCount = withdrawals.filter((w) => w.status === "PENDING").length;

  return (
    <div className="space-y-6">
      {errorMsg && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl text-xs font-semibold text-rose-700">
          {errorMsg}
        </div>
      )}
      {/* 1. HEADER & BỘ LỌC */}
      {!isSellerMode && (
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Tổng quan Hoa hồng (15%) &amp; Giải ngân Đối tác
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Số liệu đối soát tự động từ các đơn hàng đã hoàn thành (COMPLETED)
            </p>
          </div>
          <select
            value={adminShopFilter}
            onChange={(e) => setAdminShopFilter(e.target.value)}
            className="bg-slate-50 border border-slate-200 text-xs font-semibold py-2 px-3 rounded-xl text-slate-700 outline-none cursor-pointer"
          >
            <option value="ALL">Tất cả công ty đối tác</option>
            {shopsList.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* 2. THẺ VÍ TIỀN & KPI TÀI CHÍNH */}
      {isSellerMode ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-1 bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Wallet className="w-5 h-5 text-blue-600" />
                <span>Ví Đối Soát Doanh Thu</span>
              </h3>
              <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700">
                85% thực nhận
              </span>
            </div>

            <div className="p-5 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-700 text-white shadow-md">
              <span className="text-xs uppercase font-medium text-blue-100">
                Số dư khả dụng có thể rút
              </span>
              <div className="text-3xl font-black mt-2">
                {formatVND(summary.availableBalance)}
              </div>
              {summary.commissionDebt > 0 && (
                <div className="mt-2 px-2.5 py-1 rounded-lg bg-rose-500/90 text-white text-[11px] font-bold">
                  Cần nộp hoa hồng tiền mặt cho sàn: {formatVND(summary.commissionDebt)}
                </div>
              )}
              <div className="mt-4 pt-4 border-t border-white/20 flex items-center justify-between text-xs text-blue-100">
                <span>VNPay (+85%) − HH Tiền mặt (15%)</span>
                <span className="font-semibold text-white">
                  Đối soát tự động
                </span>
              </div>
            </div>

            <button
              type="button"
              disabled={!isProviderOnly || summary.availableBalance < 50000}
              onClick={() => {
                setWithdrawAmount(String(summary.availableBalance));
                setWithdrawModalOpen(true);
              }}
              className="w-full py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-500 text-white rounded-xl text-sm font-semibold transition shadow-sm flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
            >
              <ArrowDownToLine className="w-4 h-4" />
              <span>
                {!isProviderOnly
                  ? "Chỉ chủ gian hàng được rút tiền"
                  : summary.availableBalance < 50000
                    ? "Số dư tối thiểu 50.000đ để rút"
                    : "Tạo yêu cầu rút tiền về ngân hàng"}
              </span>
            </button>
          </div>

          <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="bg-white p-5 rounded-2xl border border-emerald-200 shadow-xs flex flex-col justify-between">
              <div className="text-xs font-semibold text-emerald-700">
                Đơn VNPay / Online (Cộng vào ví 85%)
              </div>
              <div className="text-2xl font-extrabold text-emerald-600 mt-2">
                +{formatVND(summary.onlineNet)}
              </div>
              <div className="text-[11px] text-slate-500 mt-2">
                Tổng thu VNPay: {formatVND(summary.onlineGross)} (Phí 15%: -{formatVND(summary.onlineGross - summary.onlineNet)})
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-rose-200 shadow-xs flex flex-col justify-between">
              <div className="text-xs font-semibold text-rose-700">
                Hoa hồng đơn Tiền mặt cần trả (15%)
              </div>
              <div className="text-2xl font-extrabold text-rose-600 mt-2">
                -{formatVND(summary.cashCommissionOwed)}
              </div>
              <div className="text-[11px] text-slate-500 mt-2">
                Tiền mặt đã thu trực tiếp: {formatVND(summary.cashGross)}
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col justify-between">
              <div className="text-xs font-semibold text-amber-700">
                Đang chờ duyệt rút tiền
              </div>
              <div className="text-2xl font-extrabold text-amber-600 mt-2">
                {formatVND(summary.totalPendingWithdrawal)}
              </div>
              <div className="text-[11px] text-slate-400 mt-2">
                {pendingCount} yêu cầu đang chờ Admin xử lý
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col justify-between">
              <div className="text-xs font-semibold text-blue-700">
                Tổng tiền đã rút / đã duyệt
              </div>
              <div className="text-2xl font-extrabold text-blue-600 mt-2">
                {formatVND(summary.totalWithdrawnCompleted)}
              </div>
              <div className="text-[11px] text-slate-400 mt-2">
                Đã đối soát và chuyển khoản
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>Tổng doanh thu hoàn thành</span>
              <DollarSign className="w-4 h-4 text-slate-400" />
            </div>
            <div className="text-2xl font-extrabold text-slate-900 mt-2">
              {formatVND(summary.totalGrossRevenue)}
            </div>
            <div className="text-[11px] text-slate-400 mt-1">
              {settlements.length} đơn hàng đã tất toán
            </div>
          </div>

          <div className="bg-gradient-to-br from-blue-600 to-indigo-700 p-5 rounded-2xl text-white shadow-md">
            <div className="flex items-center justify-between text-xs font-semibold text-blue-100">
              <span>Hoa hồng sàn thu được (15%)</span>
              <Wallet className="w-4 h-4 text-blue-200" />
            </div>
            <div className="text-2xl font-extrabold mt-2">
              {formatVND(summary.platformCommission)}
            </div>
            <div className="text-[11px] text-blue-100 mt-1">
              Phần đối tác nhận (85%): {formatVND(summary.totalSellerNet)}
            </div>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-amber-200 shadow-xs">
            <div className="flex items-center justify-between text-xs font-semibold text-amber-700">
              <span>Chờ duyệt rút tiền</span>
              <Clock className="w-4 h-4 text-amber-500" />
            </div>
            <div className="text-2xl font-extrabold text-amber-600 mt-2">
              {formatVND(summary.totalPendingWithdrawal)}
            </div>
            <div className="text-[11px] text-amber-700/80 mt-1">
              {pendingCount} yêu cầu đang chờ xử lý
            </div>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-emerald-200 shadow-xs">
            <div className="flex items-center justify-between text-xs font-semibold text-emerald-700">
              <span>Đã giải ngân cho đối tác</span>
              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
            </div>
            <div className="text-2xl font-extrabold text-emerald-600 mt-2">
              {formatVND(summary.totalWithdrawnCompleted)}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              Số dư ví đối tác còn: {formatVND(summary.availableBalance)}
            </div>
          </div>
        </div>
      )}

      {/* 3. BẢNG PHÂN RÃ HOA HỒNG THEO CÔNG TY (CHẾ ĐỘ ADMIN) */}
      {!isSellerMode && shopBreakdown.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 flex items-center gap-2">
            <Building2 className="w-4 h-4 text-blue-600" />
            <h3 className="text-sm font-bold text-slate-900">
              Đối soát Doanh thu &amp; Ví tiền theo Công ty
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider font-semibold border-b border-slate-200">
                <tr>
                  <th className="px-6 py-3">Công ty / Đối tác</th>
                  <th className="px-6 py-3 text-right">Đơn hoàn thành</th>
                  <th className="px-6 py-3 text-right">VNPay (Cộng ví 85%)</th>
                  <th className="px-6 py-3 text-right">Tiền mặt (Nợ HH 15%)</th>
                  <th className="px-6 py-3 text-right">Hoa hồng sàn (15%)</th>
                  <th className="px-6 py-3 text-right">Đã rút / Chờ rút</th>
                  <th className="px-6 py-3 text-right">Số dư ví / Nợ HH</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {shopBreakdown.map((s) => (
                  <tr key={s.shopId} className="hover:bg-slate-50/70">
                    <td className="px-6 py-3.5 font-bold text-slate-900">
                      {s.shopName}
                    </td>
                    <td className="px-6 py-3.5 text-right font-semibold text-slate-700">
                      {s.completedOrders}
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      <div className="font-bold text-emerald-600">
                        +{formatVND(s.onlineNet)}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        Tổng: {formatVND(s.onlineGross)}
                      </div>
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      <div className="font-bold text-rose-600">
                        -{formatVND(s.cashCommissionOwed)}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        Thu: {formatVND(s.cashGross)}
                      </div>
                    </td>
                    <td className="px-6 py-3.5 text-right font-bold text-blue-600">
                      +{formatVND(s.platformFee)}
                    </td>
                    <td className="px-6 py-3.5 text-right text-slate-600">
                      <div>{formatVND(s.withdrawnTotal)}</div>
                      {s.pendingWithdrawal > 0 && (
                        <div className="text-[10px] text-amber-600 font-semibold">
                          Chờ: {formatVND(s.pendingWithdrawal)}
                        </div>
                      )}
                    </td>
                    <td className="px-6 py-3.5 text-right font-extrabold">
                      {s.commissionDebt > 0 ? (
                        <span className="text-rose-600">
                          Nợ HH: {formatVND(s.commissionDebt)}
                        </span>
                      ) : (
                        <span className="text-slate-900">
                          {formatVND(s.availableBalance)}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 4. LỊCH SỬ RÚT TIỀN & ĐỐI SOÁT ĐƠN HÀNG */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-6 pt-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab("withdrawals")}
              className={`px-4 py-2.5 text-xs font-bold border-b-2 transition flex items-center gap-1.5 cursor-pointer ${
                activeTab === "withdrawals"
                  ? "border-blue-600 text-blue-600"
                  : "border-transparent text-slate-500 hover:text-slate-800"
              }`}
            >
              <Landmark className="w-4 h-4" />
              <span>Yêu cầu rút tiền ({withdrawals.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("settlements")}
              className={`px-4 py-2.5 text-xs font-bold border-b-2 transition flex items-center gap-1.5 cursor-pointer ${
                activeTab === "settlements"
                  ? "border-blue-600 text-blue-600"
                  : "border-transparent text-slate-500 hover:text-slate-800"
              }`}
            >
              <Receipt className="w-4 h-4" />
              <span>Đối soát đơn hoàn thành ({settlements.length})</span>
            </button>
          </div>
        </div>

        {loading ? (
          <div className="py-12 flex items-center justify-center gap-2 text-slate-400 text-xs">
            <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
            <span>Đang tải dữ liệu tài chính...</span>
          </div>
        ) : activeTab === "withdrawals" ? (
          withdrawals.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">
              Chưa có yêu cầu rút tiền nào.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider font-semibold border-b border-slate-200">
                  <tr>
                    <th className="px-6 py-3">Mã yêu cầu</th>
                    <th className="px-6 py-3">Công ty &amp; Tài khoản nhận</th>
                    <th className="px-6 py-3 text-right">Số tiền rút</th>
                    <th className="px-6 py-3">Thời gian</th>
                    <th className="px-6 py-3">Trạng thái</th>
                    {!isSellerMode && (
                      <th className="px-6 py-3 text-right">Xử lý</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {withdrawals.map((w) => {
                    const ui = WITHDRAWAL_STATUS_UI[w.status];
                    return (
                      <tr key={w.id} className="hover:bg-slate-50/70">
                        <td className="px-6 py-4 font-mono font-bold text-blue-700 whitespace-nowrap">
                          #{w.requestCode}
                        </td>
                        <td className="px-6 py-4">
                          <div className="font-bold text-slate-900">
                            {w.shopName}
                          </div>
                          <div className="text-[11px] text-slate-600 mt-0.5">
                            {w.bankName} • STK:{" "}
                            <span className="font-mono font-semibold">
                              {w.bankAccount}
                            </span>{" "}
                            • {w.accountHolder}
                          </div>
                          {w.note && (
                            <div className="text-[11px] text-slate-400 mt-0.5 italic">
                              Ghi chú: {w.note}
                            </div>
                          )}
                          {w.adminNote && (
                            <div className="text-[11px] text-rose-600 mt-0.5">
                              Phản hồi Admin: {w.adminNote}
                            </div>
                          )}
                        </td>
                        <td className="px-6 py-4 text-right font-extrabold text-slate-900 whitespace-nowrap">
                          {formatVND(w.amount)}
                        </td>
                        <td className="px-6 py-4 text-slate-500 whitespace-nowrap">
                          <div>{formatDateTimeVN(w.createdAt)}</div>
                          {w.processedAt && (
                            <div className="text-[10px] text-slate-400">
                              Xử lý: {formatDateTimeVN(w.processedAt)}
                            </div>
                          )}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap ${ui.badge}`}
                          >
                            {ui.label}
                          </span>
                        </td>
                        {!isSellerMode && (
                          <td className="px-6 py-4 text-right whitespace-nowrap">
                            {w.status === "PENDING" || w.status === "APPROVED" ? (
                              <div className="inline-flex items-center justify-end gap-1.5 shrink-0">
                                {w.status === "PENDING" && (
                                  <button
                                    type="button"
                                    disabled={processingId === w.id}
                                    onClick={() =>
                                      handleUpdateWithdrawalStatus(w, "APPROVED")
                                    }
                                    className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-lg font-semibold whitespace-nowrap cursor-pointer disabled:opacity-50"
                                  >
                                    Duyệt
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={processingId === w.id}
                                  onClick={() =>
                                    handleUpdateWithdrawalStatus(w, "COMPLETED")
                                  }
                                  className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-semibold whitespace-nowrap cursor-pointer disabled:opacity-50"
                                >
                                  Đã chuyển khoản
                                </button>
                                <button
                                  type="button"
                                  disabled={processingId === w.id}
                                  onClick={() =>
                                    handleUpdateWithdrawalStatus(w, "REJECTED")
                                  }
                                  className="p-1.5 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-lg cursor-pointer disabled:opacity-50"
                                  title="Từ chối"
                                >
                                  <XCircle className="w-4 h-4" />
                                </button>
                              </div>
                            ) : (
                              <span className="text-[11px] text-slate-400">
                                Đã xong
                              </span>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )
        ) : settlements.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-400">
            Chưa có đơn hàng hoàn thành nào để đối soát.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider font-semibold border-b border-slate-200">
                <tr>
                  <th className="px-6 py-3">Mã đơn</th>
                  <th className="px-6 py-3">Dịch vụ &amp; Công ty</th>
                  <th className="px-6 py-3">Thanh toán</th>
                  <th className="px-6 py-3 text-right">Tổng tiền</th>
                  <th className="px-6 py-3 text-right">Hoa hồng (15%)</th>
                  <th className="px-6 py-3 text-right">Tác động ví</th>
                  <th className="px-6 py-3">Ngày hoàn thành</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {settlements.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/70">
                    <td className="px-6 py-3.5 font-mono font-bold text-blue-700 whitespace-nowrap">
                      #{s.bookingCode}
                    </td>
                    <td className="px-6 py-3.5">
                      <div className="font-bold text-slate-900">
                        {s.serviceTitle}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {s.shopName} • KH: {s.customerName}
                      </div>
                    </td>
                    <td className="px-6 py-3.5 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap ${
                          s.isCash
                            ? "bg-amber-50 text-amber-700 border border-amber-200"
                            : "bg-blue-50 text-blue-700 border border-blue-200"
                        }`}
                      >
                        {s.isCash ? "Tiền mặt" : s.paymentMethod}
                      </span>
                    </td>
                    <td className="px-6 py-3.5 text-right font-semibold text-slate-900 whitespace-nowrap">
                      {formatVND(s.grossAmount)}
                    </td>
                    <td className="px-6 py-3.5 text-right font-bold text-blue-600 whitespace-nowrap">
                      {formatVND(s.commissionFee)}
                    </td>
                    <td className="px-6 py-3.5 text-right whitespace-nowrap">
                      {s.isCash ? (
                        <span className="font-bold text-rose-600">
                          -{formatVND(s.commissionFee)} (Nợ HH)
                        </span>
                      ) : (
                        <span className="font-bold text-emerald-600">
                          +{formatVND(s.netAmount)} (Cộng ví)
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-3.5 text-slate-500 whitespace-nowrap">
                      {formatDateTimeVN(s.settledAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 5. MODAL TẠO YÊU CẦU RÚT TIỀN */}
      {withdrawModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-2xl p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="font-bold text-base text-slate-900">
                  Tạo yêu cầu rút tiền
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Số dư khả dụng:{" "}
                  <strong className="text-blue-600">
                    {formatVND(summary.availableBalance)}
                  </strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setWithdrawModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitWithdraw} className="space-y-3.5 text-xs">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-semibold text-slate-700">
                    Số tiền muốn rút (VNĐ) *
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setWithdrawAmount(String(summary.availableBalance))
                    }
                    className="text-[11px] font-bold text-blue-600 hover:underline cursor-pointer"
                  >
                    Rút tối đa
                  </button>
                </div>
                <input
                  type="number"
                  required
                  min={50000}
                  max={summary.availableBalance}
                  value={withdrawAmount}
                  onChange={(e) => setWithdrawAmount(e.target.value)}
                  placeholder="Tối thiểu 50.000đ"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 outline-none focus:border-blue-600"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Ngân hàng nhận tiền *
                </label>
                <input
                  type="text"
                  required
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  placeholder="Ví dụ: Vietcombank, Techcombank, MBBank..."
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 outline-none focus:border-blue-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Số tài khoản *
                  </label>
                  <input
                    type="text"
                    required
                    value={bankAccount}
                    onChange={(e) => setBankAccount(e.target.value)}
                    placeholder="0071000123456"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Tên chủ tài khoản *
                  </label>
                  <input
                    type="text"
                    required
                    value={accountHolder}
                    onChange={(e) => setAccountHolder(e.target.value)}
                    placeholder="NGUYEN VAN A"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 outline-none focus:border-blue-600"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Ghi chú thêm
                </label>
                <input
                  type="text"
                  value={withdrawNote}
                  onChange={(e) => setWithdrawNote(e.target.value)}
                  placeholder="Ví dụ: Rút doanh thu tuần này"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 outline-none focus:border-blue-600"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setWithdrawModalOpen(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={submittingWithdraw}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold shadow-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {submittingWithdraw && (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  )}
                  <span>Gửi yêu cầu rút tiền</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
