"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useAdmin } from "../layout";
import {
  Users,
  UserPlus,
  Search,
  Edit,
  Trash2,
  ShieldCheck,
  Sparkles,
  CheckCircle2,
  Ban,
  Mail,
  Phone,
  Building2,
  KeyRound,
  X,
  UserCheck,
  Loader2,
  Eye,
  Star,
  CalendarCheck,
  MessageSquare,
  MapPin,
} from "lucide-react";
import { formatDateVN, formatDateTimeVN } from "@/src/lib/date-utils";

interface EmployeeBookingDetail {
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

interface EmployeeReviewDetail {
  id: number;
  bookingCode: string;
  serviceTitle: string;
  customerName: string;
  rating: number;
  comment: string;
  aspectSentiments: { aspect: string; sentiment: "POSITIVE" | "NEGATIVE" | "NEUTRAL" }[];
  createdAt: string;
}

interface EmployeeFullDetail {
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

interface CompanyEmployee {
  id: number;
  fullName: string;
  email: string | null;
  phone: string | null;
  role: "CLEANER" | "STAFF";
  isActive: boolean;
  shopId: number | null;
  shopName: string;
  totalJobs: number;
  createdAt: string;
}

interface AvailableEmployee {
  id: number;
  fullName: string;
  email: string | null;
  phone: string | null;
  role: string;
  createdAt: string;
}

export default function CompanyEmployeesPage() {
  const { viewMode, selectedSellerId, shopsList, showToast, isProviderOnly } = useAdmin();

  const [employees, setEmployees] = useState<CompanyEmployee[]>([]);
  const [loading, setLoading] = useState(true);
  const [roleFilter, setRoleFilter] = useState("ALL");
  const [adminShopFilter, setAdminShopFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState("");

  // Modal tạo tài khoản nhân viên mới
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    shopId: selectedSellerId || 1,
    fullName: "",
    email: "",
    phone: "",
    role: "CLEANER" as "CLEANER" | "STAFF",
    password: "",
    sendEmail: true,
  });
  const [submittingCreate, setSubmittingCreate] = useState(false);

  // Modal thêm nhân viên có sẵn
  const [isAssignOpen, setIsAssignOpen] = useState(false);
  const [availableList, setAvailableList] = useState<AvailableEmployee[]>([]);
  const [loadingAvailable, setLoadingAvailable] = useState(false);
  const [assignForm, setAssignForm] = useState({
    shopId: selectedSellerId || 1,
    identifier: "",
    selectedUserId: "",
  });
  const [submittingAssign, setSubmittingAssign] = useState(false);

  // Modal chỉnh sửa nhân viên
  const [editingEmployee, setEditingEmployee] = useState<CompanyEmployee | null>(null);
  const [editForm, setEditForm] = useState({
    fullName: "",
    phone: "",
    role: "CLEANER" as "CLEANER" | "STAFF",
    isActive: true,
    newPassword: "",
  });
  const [submittingEdit, setSubmittingEdit] = useState(false);

  // Modal xem chi tiết đơn hàng & đánh giá của nhân viên
  const [viewingDetail, setViewingDetail] = useState<EmployeeFullDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailTab, setDetailTab] = useState<"bookings" | "reviews">("bookings");

  const openDetailModal = async (employeeId: number) => {
    setLoadingDetail(true);
    setDetailTab("bookings");
    setViewingDetail(null);
    try {
      const res = await fetch(`/api/admin/employees?id=${employeeId}`);
      const json = await res.json();
      if (json.success && json.detail) {
        setViewingDetail(json.detail);
      } else {
        alert(json.message || "Không thể tải thông tin chi tiết nhân viên");
      }
    } catch (e) {
      console.error(e);
      alert("Lỗi kết nối máy chủ");
    } finally {
      setLoadingDetail(false);
    }
  };

  const effectiveShopId =
    isProviderOnly || viewMode === "SELLER"
      ? String(selectedSellerId)
      : adminShopFilter;

  const fetchEmployees = useCallback(async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (effectiveShopId && effectiveShopId !== "ALL") {
        params.set("shopId", effectiveShopId);
      }
      if (roleFilter !== "ALL") {
        params.set("role", roleFilter);
      }
      if (searchQuery.trim()) {
        params.set("q", searchQuery.trim());
      }

      const res = await fetch(`/api/admin/employees?${params.toString()}`);
      const json = await res.json();
      if (json.success) {
        setEmployees(json.employees || []);
      }
    } catch (e) {
      console.error("Lỗi tải danh sách nhân viên:", e);
    } finally {
      setLoading(false);
    }
  }, [effectiveShopId, roleFilter, searchQuery]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      fetchEmployees();
    }, 100);
    return () => window.clearTimeout(timer);
  }, [fetchEmployees]);

  const openCreateModal = () => {
    const defaultShop =
      isProviderOnly || viewMode === "SELLER"
        ? selectedSellerId
        : adminShopFilter !== "ALL"
          ? Number(adminShopFilter)
          : shopsList[0]?.id || 1;
    setCreateForm({
      shopId: defaultShop,
      fullName: "",
      email: "",
      phone: "",
      role: "CLEANER",
      password: "",
      sendEmail: true,
    });
    setIsCreateOpen(true);
  };

  const openAssignModal = async () => {
    const defaultShop =
      isProviderOnly || viewMode === "SELLER"
        ? selectedSellerId
        : adminShopFilter !== "ALL"
          ? Number(adminShopFilter)
          : shopsList[0]?.id || 1;
    setAssignForm({
      shopId: defaultShop,
      identifier: "",
      selectedUserId: "",
    });
    setIsAssignOpen(true);
    setLoadingAvailable(true);
    try {
      const res = await fetch("/api/admin/employees?available=true");
      const json = await res.json();
      if (json.success) {
        setAvailableList(json.availableEmployees || []);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingAvailable(false);
    }
  };

  const handleCreateEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingCreate) return;
    setSubmittingCreate(true);
    try {
      const res = await fetch("/api/admin/employees", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "CREATE",
          ...createForm,
        }),
      });
      const json = await res.json();
      if (json.success) {
        showToast(json.message || "Tạo tài khoản nhân viên thành công!");
        setIsCreateOpen(false);
        fetchEmployees();
      } else {
        alert(json.message || "Không thể tạo nhân viên");
      }
    } catch (err) {
      console.error(err);
      alert("Lỗi kết nối máy chủ");
    } finally {
      setSubmittingCreate(false);
    }
  };

  const handleAssignEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingAssign) return;
    if (!assignForm.selectedUserId && !assignForm.identifier.trim()) {
      alert("Vui lòng chọn nhân viên từ danh sách hoặc nhập Email/Số điện thoại.");
      return;
    }

    setSubmittingAssign(true);
    try {
      const res = await fetch("/api/admin/employees", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "ASSIGN",
          shopId: assignForm.shopId,
          userId: assignForm.selectedUserId ? Number(assignForm.selectedUserId) : undefined,
          identifier: assignForm.identifier.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (json.success) {
        showToast(json.message || "Thêm nhân viên vào công ty thành công!");
        setIsAssignOpen(false);
        fetchEmployees();
      } else {
        alert(json.message || "Không thể thêm nhân viên");
      }
    } catch (err) {
      console.error(err);
      alert("Lỗi kết nối máy chủ");
    } finally {
      setSubmittingAssign(false);
    }
  };

  const openEditModal = (emp: CompanyEmployee) => {
    setEditingEmployee(emp);
    setEditForm({
      fullName: emp.fullName,
      phone: emp.phone || "",
      role: emp.role,
      isActive: emp.isActive,
      newPassword: "",
    });
  };

  const handleUpdateEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEmployee || submittingEdit) return;
    setSubmittingEdit(true);
    try {
      const res = await fetch("/api/admin/employees", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          employeeId: editingEmployee.id,
          ...editForm,
        }),
      });
      const json = await res.json();
      if (json.success) {
        showToast("Cập nhật thông tin nhân viên thành công!");
        setEditingEmployee(null);
        fetchEmployees();
      } else {
        alert(json.message || "Cập nhật thất bại");
      }
    } catch (err) {
      console.error(err);
    } finally {
      setSubmittingEdit(false);
    }
  };

  const handleToggleActive = async (emp: CompanyEmployee) => {
    try {
      const res = await fetch("/api/admin/employees", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          employeeId: emp.id,
          isActive: !emp.isActive,
        }),
      });
      const json = await res.json();
      if (json.success) {
        showToast(emp.isActive ? `Đã tạm khóa ${emp.fullName}` : `Đã mở khóa ${emp.fullName}`);
        fetchEmployees();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleRemoveFromCompany = async (emp: CompanyEmployee) => {
    if (!confirm(`Bạn có chắc chắn muốn gỡ nhân viên "${emp.fullName}" khỏi ${emp.shopName}?`)) return;
    try {
      const res = await fetch(`/api/admin/employees?id=${emp.id}`, { method: "DELETE" });
      const json = await res.json();
      if (json.success) {
        showToast(json.message || "Đã gỡ nhân viên khỏi công ty");
        fetchEmployees();
      } else {
        alert(json.message);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const totalCount = employees.length;
  const activeCount = employees.filter((e) => e.isActive).length;
  const cleanerCount = employees.filter((e) => e.role === "CLEANER").length;
  const staffCount = employees.filter((e) => e.role === "STAFF").length;

  return (
    <div className="space-y-6">
      {/* KPI TỔNG QUAN NHÂN SỰ */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
          <p className="text-xs font-semibold text-slate-500">Tổng nhân viên</p>
          <p className="text-2xl font-bold text-slate-900 mt-1">{totalCount}</p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
          <p className="text-xs font-semibold text-slate-500">Đang hoạt động</p>
          <p className="text-2xl font-bold text-emerald-600 mt-1">{activeCount}</p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
          <p className="text-xs font-semibold text-slate-500">Nhân viên dọn dẹp (Cleaner)</p>
          <p className="text-2xl font-bold text-blue-600 mt-1">{cleanerCount}</p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
          <p className="text-xs font-semibold text-slate-500">Điều phối / Vận hành (Staff)</p>
          <p className="text-2xl font-bold text-amber-600 mt-1">{staffCount}</p>
        </div>
      </div>

      {/* BẢNG QUẢN LÝ NHÂN VIÊN */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden space-y-4">
        <div className="p-6 border-b border-slate-100 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
          <div>
            <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Users className="w-5 h-5 text-blue-600" />
              Quản Lý Nhân Viên Công Ty
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Tạo tài khoản mới, thêm nhân viên có sẵn vào công ty và quản lý quyền truy cập
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={openAssignModal}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
            >
              <UserCheck className="w-3.5 h-3.5 text-blue-600" />
              <span>Thêm nhân viên có sẵn</span>
            </button>
            <button
              onClick={openCreateModal}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold shadow-xs flex items-center gap-1.5 transition cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Tạo tài khoản nhân viên</span>
            </button>
          </div>
        </div>

        {/* THANH TÌM KIẾM & LỌC */}
        <div className="px-6 flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Tìm nhân viên theo tên, email, SĐT..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs outline-none focus:border-blue-600 focus:bg-white transition"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {!isProviderOnly && viewMode === "ADMIN" && (
              <select
                value={adminShopFilter}
                onChange={(e) => setAdminShopFilter(e.target.value)}
                className="bg-slate-50 border border-slate-200 text-xs font-semibold py-2 px-3 rounded-xl text-slate-700 outline-none cursor-pointer focus:border-blue-600 max-w-[220px]"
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
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="bg-slate-50 border border-slate-200 text-xs font-semibold py-2 px-3 rounded-xl text-slate-700 outline-none cursor-pointer focus:border-blue-600"
            >
              <option value="ALL">Tất cả vai trò</option>
              <option value="CLEANER">Nhân viên dọn dẹp (CLEANER)</option>
              <option value="STAFF">Nhân viên vận hành (STAFF)</option>
            </select>
          </div>
        </div>

        {/* DANH SÁCH */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-y border-slate-100 bg-slate-50/70 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-3.5 px-6">Nhân viên</th>
                <th className="py-3.5 px-4">Công ty trực thuộc</th>
                <th className="py-3.5 px-4">Vai trò</th>
                <th className="py-3.5 px-4 text-center">Đơn đã nhận</th>
                <th className="py-3.5 px-4 text-center">Trạng thái</th>
                <th className="py-3.5 px-4">Ngày tham gia</th>
                <th className="py-3.5 px-6 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    <div className="inline-flex items-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                      <span>Đang tải danh sách nhân viên...</span>
                    </div>
                  </td>
                </tr>
              ) : employees.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    Chưa có nhân viên nào thuộc công ty này. Hãy tạo tài khoản mới hoặc thêm nhân viên có sẵn!
                  </td>
                </tr>
              ) : (
                employees.map((emp) => (
                  <tr key={emp.id} className="hover:bg-slate-50/80 transition">
                    <td className="py-3.5 px-6">
                      <button
                        type="button"
                        onClick={() => openDetailModal(emp.id)}
                        className="flex items-center gap-3 text-left group cursor-pointer"
                      >
                        <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-700 font-bold flex items-center justify-center shrink-0 group-hover:bg-blue-600 group-hover:text-white transition">
                          {emp.fullName.charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <div className="font-bold text-slate-900 group-hover:text-blue-600 transition">
                            {emp.fullName}
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 mt-0.5">
                            {emp.email && (
                              <span className="inline-flex items-center gap-1">
                                <Mail className="w-3 h-3" />
                                {emp.email}
                              </span>
                            )}
                            {emp.phone && (
                              <span className="inline-flex items-center gap-1">
                                <Phone className="w-3 h-3" />
                                {emp.phone}
                              </span>
                            )}
                          </div>
                        </div>
                      </button>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="inline-flex items-center gap-1.5 text-slate-700 font-medium">
                        <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="max-w-[180px] truncate">{emp.shopName}</span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      {emp.role === "STAFF" ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 font-semibold text-[11px]">
                          <ShieldCheck className="w-3 h-3" />
                          Nhân viên (STAFF)
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 font-semibold text-[11px]">
                          <Sparkles className="w-3 h-3" />
                          Dọn dẹp (CLEANER)
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-center font-bold text-slate-800">{emp.totalJobs}</td>
                    <td className="py-3.5 px-4 text-center">
                      {emp.isActive ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 font-semibold text-[11px]">
                          <CheckCircle2 className="w-3 h-3" />
                          Hoạt động
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 font-semibold text-[11px]">
                          <Ban className="w-3 h-3" />
                          Đã khóa
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-slate-500">{formatDateVN(emp.createdAt)}</td>
                    <td className="py-3.5 px-6 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          onClick={() => openDetailModal(emp.id)}
                          title="Xem đơn hàng & đánh giá"
                          className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition cursor-pointer"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => openEditModal(emp)}
                          title="Chỉnh sửa / Đổi mật khẩu"
                          className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition cursor-pointer"
                        >
                          <Edit className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleToggleActive(emp)}
                          title={emp.isActive ? "Khóa tài khoản" : "Mở khóa tài khoản"}
                          className="p-1.5 text-slate-500 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition cursor-pointer"
                        >
                          <Ban className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleRemoveFromCompany(emp)}
                          title="Gỡ nhân viên khỏi công ty"
                          className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL 1: TẠO TÀI KHOẢN NHÂN VIÊN MỚI */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white w-full max-w-md rounded-2xl p-6 shadow-2xl border border-slate-200 space-y-4 my-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-bold text-base text-slate-900">Tạo Tài Khoản Nhân Viên Mới</h3>
              <button onClick={() => setIsCreateOpen(false)} className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateEmployee} className="space-y-3.5 text-xs">
              {(!isProviderOnly || shopsList.length > 1) && (
                <div>
                  <label className="block font-semibold text-slate-700 uppercase tracking-wider mb-1">
                    Thuộc công ty <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={createForm.shopId}
                    onChange={(e) => setCreateForm({ ...createForm, shopId: Number(e.target.value) })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 outline-none focus:border-blue-600"
                  >
                    {shopsList.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 uppercase tracking-wider mb-1">
                  Họ và tên nhân viên <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={createForm.fullName}
                  onChange={(e) => setCreateForm({ ...createForm, fullName: e.target.value })}
                  placeholder="Nguyễn Văn A"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 outline-none focus:border-blue-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 uppercase tracking-wider mb-1">
                    Email đăng nhập <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="email"
                    required
                    value={createForm.email}
                    onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
                    placeholder="nhanvien@congty.vn"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 uppercase tracking-wider mb-1">
                    Số điện thoại
                  </label>
                  <input
                    type="tel"
                    value={createForm.phone}
                    onChange={(e) => setCreateForm({ ...createForm, phone: e.target.value })}
                    placeholder="0909xxxxxx"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 outline-none focus:border-blue-600"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 uppercase tracking-wider mb-1">
                  Vai trò trong công ty
                </label>
                <select
                  value={createForm.role}
                  onChange={(e) => setCreateForm({ ...createForm, role: e.target.value as "CLEANER" | "STAFF" })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 outline-none focus:border-blue-600 cursor-pointer"
                >
                  <option value="CLEANER">Nhân viên dọn dẹp (CLEANER)</option>
                  <option value="STAFF">Nhân viên điều phối / vận hành (STAFF)</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 uppercase tracking-wider mb-1">
                  Mật khẩu đăng nhập
                </label>
                <input
                  type="text"
                  minLength={6}
                  value={createForm.password}
                  onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })}
                  placeholder="Để trống để hệ thống tự sinh mật khẩu ngẫu nhiên"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 outline-none focus:border-blue-600"
                />
              </div>

              <label className="flex items-center gap-2 text-slate-700 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={createForm.sendEmail}
                  onChange={(e) => setCreateForm({ ...createForm, sendEmail: e.target.checked })}
                  className="rounded border-slate-300 text-blue-600"
                />
                <span>Gửi tài khoản và mật khẩu về email nhân viên</span>
              </label>

              <div className="pt-3 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  disabled={submittingCreate}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-medium cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={submittingCreate}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-semibold shadow-xs cursor-pointer disabled:opacity-60"
                >
                  {submittingCreate ? "Đang tạo tài khoản..." : "Tạo nhân viên"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: THÊM NHÂN VIÊN CÓ SẴN VÀO CÔNG TY */}
      {isAssignOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-2xl p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-bold text-base text-slate-900">Thêm Nhân Viên Có Sẵn Vào Công Ty</h3>
              <button onClick={() => setIsAssignOpen(false)} className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAssignEmployee} className="space-y-3.5 text-xs">
              {(!isProviderOnly || shopsList.length > 1) && (
                <div>
                  <label className="block font-semibold text-slate-700 uppercase tracking-wider mb-1">
                    Thêm vào công ty
                  </label>
                  <select
                    value={assignForm.shopId}
                    onChange={(e) => setAssignForm({ ...assignForm, shopId: Number(e.target.value) })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 outline-none focus:border-blue-600"
                  >
                    {shopsList.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 uppercase tracking-wider mb-1">
                  Chọn nhân viên tự do (chưa thuộc công ty)
                </label>
                {loadingAvailable ? (
                  <div className="py-2 text-slate-400">Đang tải danh sách...</div>
                ) : (
                  <select
                    value={assignForm.selectedUserId}
                    onChange={(e) =>
                      setAssignForm({ ...assignForm, selectedUserId: e.target.value, identifier: "" })
                    }
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 outline-none focus:border-blue-600"
                  >
                    <option value="">-- Chọn từ danh sách nhân viên chưa có công ty --</option>
                    {availableList.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.fullName} ({u.email || u.phone}) - {u.role}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="relative py-1 text-center text-[11px] text-slate-400">
                <span className="bg-white px-2 relative z-10">Hoặc nhập trực tiếp Email / Số điện thoại</span>
                <div className="absolute inset-x-0 top-1/2 border-t border-slate-200" />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 uppercase tracking-wider mb-1">
                  Email hoặc SĐT tài khoản
                </label>
                <input
                  type="text"
                  value={assignForm.identifier}
                  onChange={(e) =>
                    setAssignForm({ ...assignForm, identifier: e.target.value, selectedUserId: "" })
                  }
                  placeholder="vd: cleaner@gmail.com hoặc 0909xxxxxx"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 outline-none focus:border-blue-600"
                />
              </div>

              <div className="pt-3 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsAssignOpen(false)}
                  disabled={submittingAssign}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-medium cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={submittingAssign}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-semibold shadow-xs cursor-pointer disabled:opacity-60"
                >
                  {submittingAssign ? "Đang thêm..." : "Thêm vào công ty"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: CHỈNH SỬA NHÂN VIÊN */}
      {editingEmployee && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-2xl p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-bold text-base text-slate-900">Chỉnh Sửa Nhân Viên</h3>
              <button onClick={() => setEditingEmployee(null)} className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleUpdateEmployee} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 uppercase tracking-wider mb-1">
                  Họ và tên <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={editForm.fullName}
                  onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 outline-none focus:border-blue-600"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 uppercase tracking-wider mb-1">
                  Số điện thoại
                </label>
                <input
                  type="tel"
                  value={editForm.phone}
                  onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 outline-none focus:border-blue-600"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 uppercase tracking-wider mb-1">
                  Vai trò
                </label>
                <select
                  value={editForm.role}
                  onChange={(e) => setEditForm({ ...editForm, role: e.target.value as "CLEANER" | "STAFF" })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 outline-none focus:border-blue-600 cursor-pointer"
                >
                  <option value="CLEANER">Nhân viên dọn dẹp (CLEANER)</option>
                  <option value="STAFF">Nhân viên điều phối / vận hành (STAFF)</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 uppercase tracking-wider mb-1 flex items-center gap-1">
                  <KeyRound className="w-3.5 h-3.5 text-slate-400" />
                  Đặt lại mật khẩu mới (nếu cần)
                </label>
                <input
                  type="text"
                  minLength={6}
                  value={editForm.newPassword}
                  onChange={(e) => setEditForm({ ...editForm, newPassword: e.target.value })}
                  placeholder="Để trống nếu giữ nguyên mật khẩu cũ"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 outline-none focus:border-blue-600"
                />
              </div>

              <div className="pt-3 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setEditingEmployee(null)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-medium cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={submittingEdit}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-semibold shadow-xs cursor-pointer disabled:opacity-60"
                >
                  {submittingEdit ? "Đang lưu..." : "Lưu thay đổi"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 4: XEM CHI TIẾT ĐƠN HÀNG & ĐÁNH GIÁ CỦA NHÂN VIÊN */}
      {(loadingDetail || viewingDetail) && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white w-full max-w-3xl rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-6 flex flex-col max-h-[88vh]">
            {loadingDetail ? (
              <div className="p-12 flex flex-col items-center justify-center text-slate-500 gap-3">
                <Loader2 className="w-7 h-7 animate-spin text-blue-600" />
                <p className="text-sm font-semibold">Đang tải đơn hàng & đánh giá của nhân viên...</p>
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
                        <h3 className="font-bold text-base text-slate-900">{viewingDetail.fullName}</h3>
                        <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 text-[10px] font-bold">
                          {viewingDetail.role}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {viewingDetail.shopName} • {viewingDetail.email || viewingDetail.phone || "---"}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => setViewingDetail(null)}
                    className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-lg cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* THỐNG KÊ NHANH */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 px-6 py-4 bg-white border-b border-slate-100">
                  <div className="bg-slate-50 rounded-xl p-3 border border-slate-100">
                    <div className="text-[11px] font-semibold text-slate-500">Tổng đơn nhận</div>
                    <div className="text-lg font-bold text-slate-900 mt-0.5">{viewingDetail.stats.totalJobs}</div>
                  </div>
                  <div className="bg-emerald-50/70 rounded-xl p-3 border border-emerald-100">
                    <div className="text-[11px] font-semibold text-emerald-700">Đã hoàn thành</div>
                    <div className="text-lg font-bold text-emerald-700 mt-0.5">{viewingDetail.stats.completedJobs}</div>
                  </div>
                  <div className="bg-blue-50/70 rounded-xl p-3 border border-blue-100">
                    <div className="text-[11px] font-semibold text-blue-700">Lượt đánh giá</div>
                    <div className="text-lg font-bold text-blue-700 mt-0.5">{viewingDetail.stats.totalReviews}</div>
                  </div>
                  <div className="bg-amber-50/70 rounded-xl p-3 border border-amber-100">
                    <div className="text-[11px] font-semibold text-amber-700">Điểm trung bình</div>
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
                              <span className="font-bold text-slate-900">{b.serviceTitle}</span>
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
                              Khách hàng: <strong>{b.customerName}</strong> ({b.customerPhone}) • Hẹn:{" "}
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
                      <div key={rev.id} className="bg-white rounded-xl border border-slate-200 p-4 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-slate-900">{rev.customerName}</span>
                            <span className="text-slate-400">•</span>
                            <span className="text-slate-600 font-medium">{rev.serviceTitle}</span>
                            <span className="font-mono text-[11px] text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded">
                              #{rev.bookingCode}
                            </span>
                          </div>
                          <div className="flex items-center gap-1 text-amber-500 font-bold">
                            {Array.from({ length: 5 }).map((_, idx) => (
                              <Star
                                key={idx}
                                className={`w-3.5 h-3.5 ${
                                  idx < rev.rating ? "fill-amber-400 text-amber-400" : "text-slate-200"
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
      )}
    </div>
  );
}
