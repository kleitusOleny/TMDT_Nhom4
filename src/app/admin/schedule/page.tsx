"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useAdmin } from "../layout";
import { formatDateVN, formatDateTimeVN } from "@/src/lib/date-utils";
import DateInputVN from "@/src/components/DateInputVN";
import EmployeeDetailModal from "@/src/components/EmployeeDetailModal";
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Users,
  LayoutGrid,
  Clock,
  MapPin,
  AlertCircle,
  CheckCircle2,
  Loader2,
  X,
  UserCheck,
  Building2,
  Banknote,
  FileText,
} from "lucide-react";

interface ScheduleEmployee {
  id: number;
  fullName: string;
  phone: string | null;
  role: string;
  shopId: number | null;
  shopName: string;
}

interface ScheduleBooking {
  id: number;
  bookingCode: string;
  scheduledDate: string;
  status: "PENDING" | "CONFIRMED" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED";
  totalPrice: number;
  address: string;
  note: string | null;
  serviceId: number;
  serviceTitle: string;
  shopId: number;
  shopName: string;
  customerName: string;
  customerPhone: string;
  cleanerId: number | null;
  cleanerName: string | null;
}

function getMondayOfWeek(d: Date): Date {
  const date = new Date(d);
  date.setHours(0, 0, 0, 0);
  const day = date.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  date.setDate(date.getDate() + diff);
  return date;
}

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function getTimeHHMM(isoStr: string): string {
  const d = new Date(isoStr);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

const STATUS_STYLE: Record<string, { label: string; card: string; badge: string }> = {
  PENDING: {
    label: "Chờ xác nhận",
    card: "bg-amber-50/90 border-amber-200 hover:border-amber-400",
    badge: "bg-amber-100 text-amber-800",
  },
  CONFIRMED: {
    label: "Đã xác nhận",
    card: "bg-blue-50/90 border-blue-200 hover:border-blue-400",
    badge: "bg-blue-100 text-blue-800",
  },
  IN_PROGRESS: {
    label: "Đang thực hiện",
    card: "bg-orange-50/90 border-orange-200 hover:border-orange-400",
    badge: "bg-orange-100 text-orange-800",
  },
  COMPLETED: {
    label: "Hoàn thành",
    card: "bg-emerald-50/90 border-emerald-200 hover:border-emerald-400",
    badge: "bg-emerald-100 text-emerald-800",
  },
  CANCELLED: {
    label: "Đã hủy",
    card: "bg-rose-50/80 border-rose-200 opacity-70",
    badge: "bg-rose-100 text-rose-700",
  },
};

const DAY_NAMES = ["Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7", "Chủ Nhật"];

export default function AdminSchedulePage() {
  const { viewMode, selectedSellerId, shopsList, showToast, isProviderOnly } = useAdmin();
  const canDispatchEmployees = isProviderOnly;

  const [weekStart, setWeekStart] = useState<Date>(() => getMondayOfWeek(new Date()));
  const [scheduleView, setScheduleView] = useState<"matrix" | "calendar">("matrix");
  const [adminShopFilter, setAdminShopFilter] = useState<string>("ALL");
  const [cleanerFilter, setCleanerFilter] = useState<string>("ALL");

  const [employees, setEmployees] = useState<ScheduleEmployee[]>([]);
  const [bookings, setBookings] = useState<ScheduleBooking[]>([]);
  const [unassignedBookings, setUnassignedBookings] = useState<ScheduleBooking[]>([]);
  const [loading, setLoading] = useState(true);

  // Chọn nhanh nhân viên cho đơn chưa phân công
  const [quickAssignMap, setQuickAssignMap] = useState<Record<number, string>>({});
  const [assigningId, setAssigningId] = useState<number | null>(null);

  // Modal chi tiết / điều phối lịch
  const [selectedBooking, setSelectedBooking] = useState<ScheduleBooking | null>(null);
  const [detailEmployeeId, setDetailEmployeeId] = useState<number | null>(null);
  const [editCleanerId, setEditCleanerId] = useState<string>("");
  const [editDate, setEditDate] = useState<string>("");
  const [editTime, setEditTime] = useState<string>("09:00");
  const [editStatus, setEditStatus] = useState<string>("CONFIRMED");
  const [savingModal, setSavingModal] = useState(false);

  const effectiveShopId =
    isProviderOnly || viewMode === "SELLER" ? String(selectedSellerId) : adminShopFilter;

  const weekDays = useMemo(() => {
    return Array.from({ length: 7 }).map((_, idx) => {
      const d = new Date(weekStart);
      d.setDate(d.getDate() + idx);
      return {
        date: d,
        iso: toIsoDate(d),
        label: DAY_NAMES[idx],
        display: formatDateVN(d),
        isToday: toIsoDate(d) === toIsoDate(new Date()),
      };
    });
  }, [weekStart]);

  const fetchSchedule = useCallback(async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      params.set("weekStart", toIsoDate(weekStart));
      if (effectiveShopId && effectiveShopId !== "ALL") {
        params.set("shopId", effectiveShopId);
      }
      if (cleanerFilter && cleanerFilter !== "ALL") {
        params.set("cleanerId", cleanerFilter);
      }
      const res = await fetch(`/api/admin/schedule?${params.toString()}`);
      const json = await res.json();
      if (json.success) {
        setEmployees(json.employees || []);
        setBookings(json.bookings || []);
        setUnassignedBookings(json.unassignedBookings || []);
      }
    } catch (e) {
      console.error("Lỗi tải lịch trực quan:", e);
    } finally {
      setLoading(false);
    }
  }, [weekStart, effectiveShopId, cleanerFilter]);

  useEffect(() => {
    fetchSchedule();
  }, [fetchSchedule]);

  const shiftWeek = (days: number) => {
    const next = new Date(weekStart);
    next.setDate(next.getDate() + days);
    setWeekStart(next);
  };

  const handleQuickAssign = async (booking: ScheduleBooking) => {
    const pickedCleanerId = quickAssignMap[booking.id];
    if (!pickedCleanerId) {
      alert("Vui lòng chọn nhân viên để phân công!");
      return;
    }
    setAssigningId(booking.id);
    try {
      const res = await fetch("/api/admin/schedule", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookingId: booking.id,
          cleanerId: Number(pickedCleanerId),
        }),
      });
      const json = await res.json();
      if (json.success) {
        showToast(`Đã phân công đơn #${booking.bookingCode} thành công!`);
        fetchSchedule();
      } else {
        alert(json.message);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setAssigningId(null);
    }
  };

  const openBookingModal = (b: ScheduleBooking) => {
    setSelectedBooking(b);
    setEditCleanerId(b.cleanerId ? String(b.cleanerId) : "");
    const d = new Date(b.scheduledDate);
    setEditDate(toIsoDate(d));
    setEditTime(getTimeHHMM(b.scheduledDate));
    setEditStatus(b.status);
  };

  const handleSaveBookingSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBooking || savingModal) return;
    setSavingModal(true);
    try {
      const res = await fetch("/api/admin/schedule", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookingId: selectedBooking.id,
          cleanerId: editCleanerId ? Number(editCleanerId) : null,
          scheduledDate: editDate ? `${editDate}T${editTime || "09:00"}:00` : undefined,
          status: editStatus,
        }),
      });
      const json = await res.json();
      if (json.success) {
        showToast("Đã cập nhật lịch phân công đơn hàng!");
        setSelectedBooking(null);
        fetchSchedule();
      } else {
        alert(json.message);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setSavingModal(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. HÀNG ĐỢI ĐƠN CHỜ CÔNG TY TỰ PHÂN PHỐI */}
      {unassignedBookings.length > 0 && (
        <div className="bg-amber-50/80 border border-amber-200 rounded-2xl p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-amber-900">
              <AlertCircle className="w-5 h-5 text-amber-600 shrink-0" />
              <div>
                <h3 className="text-sm font-bold">
                  Có {unassignedBookings.length} đơn hàng chờ công ty tự phân phối nhân viên
                </h3>
                <p className="text-xs text-amber-700">
                  {canDispatchEmployees
                    ? "Các đơn này khách hàng chưa chọn nhân viên hoặc mới đặt. Hãy chọn nhân viên rảnh lịch bên dưới để phân công."
                    : "Các đơn này đang chờ công ty cung cấp dịch vụ tự phân công nhân viên thực hiện."}
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {unassignedBookings.map((b) => {
              const eligibleEmployees = employees.filter((emp) => emp.shopId === b.shopId);
              return (
                <div
                  key={b.id}
                  className="bg-white rounded-xl border border-amber-200/80 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs"
                >
                  <div
                    onClick={() => openBookingModal(b)}
                    className="space-y-1 text-xs min-w-0 cursor-pointer hover:opacity-80 transition"
                    title="Nhấn để xem chi tiết đơn hàng"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded">
                        #{b.bookingCode}
                      </span>
                      <span className="font-bold text-slate-900 truncate">{b.serviceTitle}</span>
                    </div>
                    <div className="text-slate-600">
                      Hẹn: <strong>{formatDateVN(b.scheduledDate)} ({getTimeHHMM(b.scheduledDate)})</strong> • Khách: {b.customerName}
                    </div>
                    <div className="text-slate-500 truncate">{b.address}</div>
                  </div>

                  {canDispatchEmployees ? (
                    <div className="flex items-center gap-2 shrink-0">
                      <select
                        value={quickAssignMap[b.id] || ""}
                        onChange={(e) => setQuickAssignMap({ ...quickAssignMap, [b.id]: e.target.value })}
                        className="bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-2 text-xs font-medium text-slate-800 outline-none focus:border-blue-600 max-w-[170px]"
                      >
                        <option value="">-- Chọn nhân viên --</option>
                        {eligibleEmployees.map((emp) => (
                          <option key={emp.id} value={emp.id}>
                            {emp.fullName}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={assigningId === b.id}
                        onClick={() => handleQuickAssign(b)}
                        className="px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition cursor-pointer disabled:opacity-50"
                      >
                        {assigningId === b.id ? "Đang gán..." : "Phân công"}
                      </button>
                    </div>
                  ) : (
                    <span className="shrink-0 px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 text-[11px] font-semibold">
                      Chờ {b.shopName} phân công
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 2. THANH ĐIỀU KHIỂN LỊCH TRỰC QUAN */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => shiftWeek(-7)}
              className="p-2 bg-slate-100 hover:bg-slate-200 rounded-xl text-slate-700 transition cursor-pointer"
              title="Tuần trước"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setWeekStart(getMondayOfWeek(new Date()))}
              className="px-3.5 py-2 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-xl text-xs font-bold transition cursor-pointer"
            >
              Tuần này
            </button>
            <button
              type="button"
              onClick={() => shiftWeek(7)}
              className="p-2 bg-slate-100 hover:bg-slate-200 rounded-xl text-slate-700 transition cursor-pointer"
              title="Tuần sau"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <div className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 flex items-center gap-1.5">
              <Calendar className="w-4 h-4 text-blue-600" />
              <span>
                {weekDays[0].display} — {weekDays[6].display}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {!isProviderOnly && viewMode === "ADMIN" && (
              <select
                value={adminShopFilter}
                onChange={(e) => setAdminShopFilter(e.target.value)}
                className="bg-slate-50 border border-slate-200 text-xs font-semibold py-2 px-3 rounded-xl text-slate-700 outline-none cursor-pointer"
              >
                <option value="ALL">Tất cả công ty</option>
                {shopsList.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            )}

            <select
              value={cleanerFilter}
              onChange={(e) => setCleanerFilter(e.target.value)}
              className="bg-slate-50 border border-slate-200 text-xs font-semibold py-2 px-3 rounded-xl text-slate-700 outline-none cursor-pointer"
            >
              <option value="ALL">Tất cả nhân viên</option>
              <option value="UNASSIGNED">Chưa phân công</option>
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.fullName}
                </option>
              ))}
            </select>

            <div className="bg-slate-100 p-1 rounded-xl flex items-center text-xs font-semibold">
              <button
                type="button"
                onClick={() => setScheduleView("matrix")}
                className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition cursor-pointer ${
                  scheduleView === "matrix" ? "bg-white text-blue-600 shadow-xs font-bold" : "text-slate-600"
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>Theo Nhân viên</span>
              </button>
              <button
                type="button"
                onClick={() => setScheduleView("calendar")}
                className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition cursor-pointer ${
                  scheduleView === "calendar" ? "bg-white text-blue-600 shadow-xs font-bold" : "text-slate-600"
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>Lịch 7 ngày</span>
              </button>
            </div>
          </div>
        </div>

        {/* CHÚ THÍCH TRẠNG THÁI */}
        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100 text-[11px] font-semibold">
          {Object.entries(STATUS_STYLE).map(([key, st]) => (
            <span key={key} className={`px-2.5 py-1 rounded-full ${st.badge}`}>
              {st.label}
            </span>
          ))}
        </div>
      </div>

      {/* 3. BẢNG LỊCH LÀM VIỆC */}
      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 py-16 text-center text-slate-400">
          <div className="inline-flex items-center gap-2">
            <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
            <span className="text-sm font-medium">Đang tải lịch làm việc...</span>
          </div>
        </div>
      ) : scheduleView === "matrix" ? (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-x-auto">
          <table className="w-full min-w-[1000px] border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200">
                <th className="py-3.5 px-4 text-left text-xs font-bold text-slate-700 w-52 sticky left-0 bg-slate-50 z-10 border-r border-slate-200">
                  Nhân viên ({employees.length})
                </th>
                {weekDays.map((day) => (
                  <th
                    key={day.iso}
                    className={`py-3 px-2.5 text-center border-r border-slate-100 last:border-r-0 ${
                      day.isToday ? "bg-blue-50/70" : ""
                    }`}
                  >
                    <div className={`text-xs font-bold ${day.isToday ? "text-blue-700" : "text-slate-800"}`}>
                      {day.label}
                    </div>
                    <div className={`text-[11px] mt-0.5 ${day.isToday ? "text-blue-600 font-bold" : "text-slate-500"}`}>
                      {day.display}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {employees.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-xs text-slate-400">
                    Chưa có nhân viên nào trong công ty được chọn.
                  </td>
                </tr>
              ) : (
                employees.map((emp) => (
                  <tr key={emp.id} className="align-top hover:bg-slate-50/40">
                    <td className="p-3.5 sticky left-0 bg-white z-10 border-r border-slate-200">
                      <button
                        type="button"
                        onClick={() => setDetailEmployeeId(emp.id)}
                        className="w-full text-left flex items-center gap-2.5 group cursor-pointer"
                        title="Nhấn để xem chi tiết nhân viên"
                      >
                        <div className="w-8 h-8 rounded-lg bg-blue-100 text-blue-700 font-bold text-xs flex items-center justify-center shrink-0 group-hover:bg-blue-600 group-hover:text-white transition">
                          {emp.fullName.charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 group-hover:text-blue-600 group-hover:underline truncate transition">
                            {emp.fullName}
                          </div>
                          <div className="text-[10px] text-slate-500 truncate">{emp.shopName}</div>
                        </div>
                      </button>
                    </td>
                    {weekDays.map((day) => {
                      const dayBookings = bookings.filter(
                        (b) => b.cleanerId === emp.id && toIsoDate(new Date(b.scheduledDate)) === day.iso
                      );
                      return (
                        <td
                          key={day.iso}
                          className={`p-2 border-r border-slate-100 last:border-r-0 min-h-[84px] ${
                            day.isToday ? "bg-blue-50/20" : ""
                          }`}
                        >
                          <div className="space-y-1.5">
                            {dayBookings.map((b) => {
                              const st = STATUS_STYLE[b.status] || STATUS_STYLE.PENDING;
                              return (
                                <button
                                  key={b.id}
                                  type="button"
                                  onClick={() => openBookingModal(b)}
                                  className={`w-full text-left p-2 rounded-xl border text-[11px] transition cursor-pointer ${st.card}`}
                                >
                                  <div className="flex items-center justify-between gap-1 font-bold text-slate-900">
                                    <span>{getTimeHHMM(b.scheduledDate)}</span>
                                    <span className="font-mono text-[10px] text-blue-700">#{b.bookingCode}</span>
                                  </div>
                                  <div className="font-semibold text-slate-800 truncate mt-0.5">
                                    {b.serviceTitle}
                                  </div>
                                  <div className="text-[10px] text-slate-600 truncate">{b.customerName}</div>
                                </button>
                              );
                            })}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-7 gap-3">
          {weekDays.map((day) => {
            const dayBookings = bookings.filter((b) => toIsoDate(new Date(b.scheduledDate)) === day.iso);
            return (
              <div
                key={day.iso}
                className={`rounded-2xl border p-3 flex flex-col min-h-[340px] ${
                  day.isToday ? "bg-blue-50/40 border-blue-300" : "bg-white border-slate-200"
                }`}
              >
                <div className="pb-2.5 mb-2.5 border-b border-slate-100 flex items-center justify-between">
                  <div>
                    <div className={`text-xs font-bold ${day.isToday ? "text-blue-700" : "text-slate-900"}`}>
                      {day.label}
                    </div>
                    <div className="text-[11px] text-slate-500">{day.display}</div>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-bold">
                    {dayBookings.length}
                  </span>
                </div>

                <div className="space-y-2 flex-1">
                  {dayBookings.length === 0 ? (
                    <div className="text-[11px] text-slate-400 italic text-center py-6">Trống lịch</div>
                  ) : (
                    dayBookings.map((b) => {
                      const st = STATUS_STYLE[b.status] || STATUS_STYLE.PENDING;
                      return (
                        <div
                          key={b.id}
                          role="button"
                          tabIndex={0}
                          onClick={() => openBookingModal(b)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              openBookingModal(b);
                            }
                          }}
                          className={`w-full text-left p-2.5 rounded-xl border text-[11px] transition cursor-pointer ${st.card}`}
                        >
                          <div className="flex items-center justify-between font-bold text-slate-900">
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              {getTimeHHMM(b.scheduledDate)}
                            </span>
                            <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${st.badge}`}>
                              {st.label}
                            </span>
                          </div>
                          <div className="font-bold text-slate-800 truncate mt-1">{b.serviceTitle}</div>
                          <div className="text-[10px] text-slate-600 mt-0.5 truncate">
                            NV:{" "}
                            {b.cleanerId ? (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setDetailEmployeeId(b.cleanerId);
                                }}
                                className="font-bold text-blue-700 hover:underline cursor-pointer"
                                title="Nhấn để xem chi tiết nhân viên"
                              >
                                {b.cleanerName || "Nhân viên"}
                              </button>
                            ) : (
                              <strong>Chưa gán</strong>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-500 truncate">KH: {b.customerName}</div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* MODAL CHI TIẾT ĐƠN HÀNG & ĐIỀU PHỐI LỊCH */}
      {selectedBooking && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white w-full max-w-lg rounded-2xl p-6 shadow-2xl border border-slate-200 space-y-4 my-6">
            <div className="flex items-start justify-between pb-3 border-b border-slate-100 gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-bold text-base text-slate-900">
                    Đơn hàng #{selectedBooking.bookingCode}
                  </h3>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                      (STATUS_STYLE[selectedBooking.status] || STATUS_STYLE.PENDING).badge
                    }`}
                  >
                    {(STATUS_STYLE[selectedBooking.status] || STATUS_STYLE.PENDING).label}
                  </span>
                </div>
                <p className="text-xs font-semibold text-blue-700 mt-1">
                  {selectedBooking.serviceTitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedBooking(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* THÔNG TIN CHI TIẾT ĐƠN HÀNG */}
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200/80 text-xs space-y-2 text-slate-700">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div className="flex items-center gap-1.5">
                  <UserCheck className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                  <span>
                    Khách hàng: <strong>{selectedBooking.customerName}</strong> ({selectedBooking.customerPhone})
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Banknote className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>
                    Tổng tiền:{" "}
                    <strong className="text-emerald-700">
                      {selectedBooking.totalPrice.toLocaleString("vi-VN")}đ
                    </strong>
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span>
                    Lịch hẹn: <strong>{formatDateTimeVN(selectedBooking.scheduledDate)}</strong>
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                  <span>
                    Đơn vị: <strong>{selectedBooking.shopName}</strong>
                  </span>
                </div>
              </div>

              <div className="flex items-start gap-1.5 pt-1 border-t border-slate-200/70">
                <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0 mt-0.5" />
                <span>
                  Địa chỉ: <strong>{selectedBooking.address}</strong>
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-purple-600 shrink-0" />
                <span>
                  Nhân viên phụ trách:{" "}
                  {selectedBooking.cleanerId ? (
                    <button
                      type="button"
                      onClick={() => {
                        const cid = selectedBooking.cleanerId;
                        setSelectedBooking(null);
                        setDetailEmployeeId(cid);
                      }}
                      className="font-bold text-blue-600 hover:underline cursor-pointer"
                    >
                      {selectedBooking.cleanerName || "Nhân viên"}
                    </button>
                  ) : (
                    <strong className="text-amber-700">Chưa phân công</strong>
                  )}
                </span>
              </div>

              {selectedBooking.note && (
                <div className="flex items-start gap-1.5 pt-1 border-t border-slate-200/70">
                  <FileText className="w-3.5 h-3.5 text-slate-500 shrink-0 mt-0.5" />
                  <span>
                    Ghi chú: <em className="text-slate-600">{selectedBooking.note}</em>
                  </span>
                </div>
              )}
            </div>

            {canDispatchEmployees ? (
              <form onSubmit={handleSaveBookingSchedule} className="space-y-3.5 text-xs pt-1 border-t border-slate-100">
                <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Điều phối &amp; Cập nhật lịch làm việc
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 uppercase tracking-wider mb-1">
                    Phân công nhân viên thực hiện
                  </label>
                  <select
                    value={editCleanerId}
                    onChange={(e) => setEditCleanerId(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 outline-none focus:border-blue-600"
                  >
                    <option value="">-- Chưa phân công (Công ty tự điều phối sau) --</option>
                    {employees
                      .filter((e) => e.shopId === selectedBooking.shopId)
                      .map((emp) => (
                        <option key={emp.id} value={emp.id}>
                          {emp.fullName} ({emp.role})
                        </option>
                      ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 uppercase tracking-wider mb-1">
                      Ngày làm việc
                    </label>
                    <DateInputVN
                      value={editDate}
                      onChange={(val) => setEditDate(val)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 outline-none focus:border-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 uppercase tracking-wider mb-1">
                      Giờ hẹn
                    </label>
                    <input
                      type="time"
                      value={editTime}
                      onChange={(e) => setEditTime(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 outline-none focus:border-blue-600"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 uppercase tracking-wider mb-1">
                    Trạng thái đơn hàng
                  </label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 outline-none focus:border-blue-600"
                  >
                    <option value="PENDING">Chờ xác nhận (PENDING)</option>
                    <option value="CONFIRMED">Đã xác nhận (CONFIRMED)</option>
                    <option value="IN_PROGRESS">Đang thực hiện (IN_PROGRESS)</option>
                    <option value="COMPLETED">Hoàn thành (COMPLETED)</option>
                    <option value="CANCELLED">Đã hủy (CANCELLED)</option>
                  </select>
                </div>

                <div className="pt-2 flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setSelectedBooking(null)}
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-medium cursor-pointer"
                  >
                    Đóng
                  </button>
                  <button
                    type="submit"
                    disabled={savingModal}
                    className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-semibold shadow-xs cursor-pointer disabled:opacity-60 inline-flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{savingModal ? "Đang lưu..." : "Lưu điều phối"}</span>
                  </button>
                </div>
              </form>
            ) : (
              <div className="pt-2 border-t border-slate-100 space-y-3">
                <div className="p-3 bg-amber-50 border border-amber-200/80 rounded-xl text-xs text-amber-800">
                  Admin chỉ xem thông tin đơn hàng và lịch làm việc. Chỉ công ty cung cấp dịch vụ mới có quyền điều phối nhân viên thực hiện.
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setSelectedBooking(null)}
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-medium cursor-pointer"
                  >
                    Đóng
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
      {/* MODAL CHI TIẾT NHÂN VIÊN */}
      <EmployeeDetailModal
        employeeId={detailEmployeeId}
        onClose={() => setDetailEmployeeId(null)}
      />
    </div>
  );
}
