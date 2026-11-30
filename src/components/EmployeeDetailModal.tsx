"use client";

import React, { useEffect, useState } from "react";
import {
  CalendarCheck,
  Loader2,
  MapPin,
  MessageSquare,
  Star,
  X,
} from "lucide-react";
import { formatDateTimeVN } from "@/src/lib/date-utils";

export interface EmployeeBookingDetail {
  id: number;
  bookingCode: string;
  scheduledDate: string;
  address: string;
  totalPrice: number;
  status: "PENDING" | "CONFIRMED" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED";
  serviceTitle: string;
  customerName: string;
  customerPhone: string;
  hasReview: boolean;
}

export interface EmployeeReviewDetail {
  id: number;
  bookingCode: string;
  serviceTitle: string;
  customerName: string;
  rating: number;
  comment: string;
  aspectSentiments: {
    aspect: string;
    sentiment: "POSITIVE" | "NEGATIVE" | "NEUTRAL";
  }[];
  createdAt: string;
}

export interface EmployeeFullDetail {
  id: number;
  fullName: string;
  email: string | null;
  phone: string | null;
  role: "CLEANER" | "STAFF";
  isActive: boolean;
  shopName: string;
  createdAt: string;
  stats: {
    totalJobs: number;
    completedJobs: number;
    totalReviews: number;
    averageRating: number;
  };
  bookings: EmployeeBookingDetail[];
  reviews: EmployeeReviewDetail[];
}

interface EmployeeDetailModalProps {
  employeeId: number | null;
  onClose: () => void;
}

export default function EmployeeDetailModal({
  employeeId,
  onClose,
}: EmployeeDetailModalProps) {
  const [viewingDetail, setViewingDetail] = useState<EmployeeFullDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailTab, setDetailTab] = useState<"bookings" | "reviews">("bookings");

  useEffect(() => {
    if (!employeeId) {
      setViewingDetail(null);
      setLoadingDetail(false);
      return;
    }

    let cancelled = false;
    const fetchDetail = async () => {
      setLoadingDetail(true);
      setDetailTab("bookings");
      setViewingDetail(null);
      try {
        const res = await fetch(`/api/admin/employees?id=${employeeId}`);
        const json = await res.json();
        if (cancelled) return;
        if (json.success && json.detail) {
          setViewingDetail(json.detail);
        } else {
          alert(json.message || "Không thể tải thông tin chi tiết nhân viên");
          onClose();
        }
      } catch (e) {
        if (!cancelled) {
          console.error(e);
          alert("Lỗi kết nối máy chủ");
          onClose();
        }
      } finally {
        if (!cancelled) setLoadingDetail(false);
      }
    };

    fetchDetail();
    return () => {
      cancelled = true;
    };
  }, [employeeId, onClose]);

  if (!employeeId && !loadingDetail && !viewingDetail) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white w-full max-w-3xl rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-6 flex flex-col max-h-[88vh]">
        {loadingDetail ? (
          <div className="p-12 flex flex-col items-center justify-center text-slate-500 gap-3">
            <Loader2 className="w-7 h-7 animate-spin text-blue-600" />
            <p className="text-sm font-semibold">
              Đang tải thông tin chi tiết nhân viên...
            </p>
          </div>
        ) : viewingDetail ? (
          <>
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/60">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-blue-600 text-white font-bold text-lg flex items-center justify-center">
                  {viewingDetail.fullName.charAt(0).toUpperCase()}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-base text-slate-900">
                      {viewingDetail.fullName}
                    </h3>
                    <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 text-[10px] font-bold">
                      {viewingDetail.role}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {viewingDetail.shopName} •{" "}
                    {viewingDetail.email || viewingDetail.phone || "---"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* THỐNG KÊ NHANH */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 px-6 py-4 bg-white border-b border-slate-100">
              <div className="bg-slate-50 rounded-xl p-3 border border-slate-100">
                <div className="text-[11px] font-semibold text-slate-500">
                  Tổng đơn nhận
                </div>
                <div className="text-lg font-bold text-slate-900 mt-0.5">
                  {viewingDetail.stats.totalJobs}
                </div>
              </div>
              <div className="bg-emerald-50/70 rounded-xl p-3 border border-emerald-100">
                <div className="text-[11px] font-semibold text-emerald-700">
                  Đã hoàn thành
                </div>
                <div className="text-lg font-bold text-emerald-700 mt-0.5">
                  {viewingDetail.stats.completedJobs}
                </div>
              </div>
              <div className="bg-blue-50/70 rounded-xl p-3 border border-blue-100">
                <div className="text-[11px] font-semibold text-blue-700">
                  Lượt đánh giá
                </div>
                <div className="text-lg font-bold text-blue-700 mt-0.5">
                  {viewingDetail.stats.totalReviews}
                </div>
              </div>
              <div className="bg-amber-50/70 rounded-xl p-3 border border-amber-100">
                <div className="text-[11px] font-semibold text-amber-700">
                  Điểm trung bình
                </div>
                <div className="text-lg font-bold text-amber-600 mt-0.5 flex items-center gap-1">
                  <span>{viewingDetail.stats.averageRating || "—"}</span>
                  <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                </div>
              </div>
            </div>

            {/* TABS CHUYỂN ĐỔI */}
            <div className="px-6 pt-3 border-b border-slate-100 flex items-center gap-2 bg-white">
              <button
                type="button"
                onClick={() => setDetailTab("bookings")}
                className={`px-4 py-2.5 text-xs font-bold border-b-2 transition flex items-center gap-1.5 cursor-pointer ${
                  detailTab === "bookings"
                    ? "border-blue-600 text-blue-600"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                <CalendarCheck className="w-4 h-4" />
                <span>Đơn hàng đảm nhận ({viewingDetail.bookings.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setDetailTab("reviews")}
                className={`px-4 py-2.5 text-xs font-bold border-b-2 transition flex items-center gap-1.5 cursor-pointer ${
                  detailTab === "reviews"
                    ? "border-blue-600 text-blue-600"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                <MessageSquare className="w-4 h-4" />
                <span>Đánh giá từ khách ({viewingDetail.reviews.length})</span>
              </button>
            </div>

            {/* NỘI DUNG TAB */}
            <div className="p-6 overflow-y-auto flex-1 space-y-3 text-xs bg-slate-50/40">
              {detailTab === "bookings" ? (
                viewingDetail.bookings.length === 0 ? (
                  <div className="py-10 text-center text-slate-400">
                    Nhân viên này chưa đảm nhận đơn hàng nào.
                  </div>
                ) : (
                  viewingDetail.bookings.map((b) => (
                    <div
                      key={b.id}
                      className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-md">
                            #{b.bookingCode}
                          </span>
                          <span className="font-bold text-slate-900">
                            {b.serviceTitle}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              b.status === "COMPLETED"
                                ? "bg-emerald-50 text-emerald-700"
                                : b.status === "CANCELLED"
                                  ? "bg-rose-50 text-rose-700"
                                  : b.status === "IN_PROGRESS"
                                    ? "bg-amber-50 text-amber-700"
                                    : "bg-slate-100 text-slate-700"
                            }`}
                          >
                            {b.status}
                          </span>
                        </div>
                        <div className="text-slate-600">
                          Khách hàng: <strong>{b.customerName}</strong> (
                          {b.customerPhone}) • Hẹn:{" "}
                          <strong>{formatDateTimeVN(b.scheduledDate)}</strong>
                        </div>
                        <div className="text-slate-500 flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                          <span>{b.address}</span>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-sm font-bold text-slate-900">
                          {b.totalPrice.toLocaleString("vi-VN")}đ
                        </div>
                        {b.hasReview && (
                          <span className="inline-block mt-1 text-[10px] font-semibold text-amber-600 bg-amber-50 px-2 py-0.5 rounded-full">
                            Đã có đánh giá
                          </span>
                        )}
                      </div>
                    </div>
                  ))
                )
              ) : viewingDetail.reviews.length === 0 ? (
                <div className="py-10 text-center text-slate-400">
                  Chưa có đánh giá nào từ khách hàng cho nhân viên này.
                </div>
              ) : (
                viewingDetail.reviews.map((rev) => (
                  <div
                    key={rev.id}
                    className="bg-white rounded-xl border border-slate-200 p-4 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900">
                          {rev.customerName}
                        </span>
                        <span className="text-slate-400">•</span>
                        <span className="text-slate-600 font-medium">
                          {rev.serviceTitle}
                        </span>
                        <span className="font-mono text-[11px] text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded">
                          #{rev.bookingCode}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 text-amber-500 font-bold">
                        {Array.from({ length: 5 }).map((_, idx) => (
                          <Star
                            key={idx}
                            className={`w-3.5 h-3.5 ${
                              idx < rev.rating
                                ? "fill-amber-400 text-amber-400"
                                : "text-slate-200"
                            }`}
                          />
                        ))}
                        <span className="ml-1 text-slate-700">{rev.rating}/5</span>
                      </div>
                    </div>

                    <p className="text-slate-700 leading-relaxed bg-slate-50 p-3 rounded-lg border border-slate-100">
                      {rev.comment}
                    </p>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                      <div className="flex flex-wrap gap-1.5">
                        {rev.aspectSentiments.map((asp, idx) => (
                          <span
                            key={idx}
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                              asp.sentiment === "POSITIVE"
                                ? "bg-emerald-50 text-emerald-700"
                                : asp.sentiment === "NEGATIVE"
                                  ? "bg-rose-50 text-rose-700"
                                  : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {asp.aspect}:{" "}
                            {asp.sentiment === "POSITIVE"
                              ? "Tích cực"
                              : asp.sentiment === "NEGATIVE"
                                ? "Tiêu cực"
                                : "Trung tính"}
                          </span>
                        ))}
                      </div>
                      <span className="text-[11px] text-slate-400">
                        {formatDateTimeVN(rev.createdAt)}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}
