"use client";

import React, { useState, useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Header from "@/src/components/Header";
import Footer from "@/src/components/Footer";
import DateInputVN from "@/src/components/DateInputVN";
import { formatDateVN } from "@/src/lib/date-utils";
import {
  MapPin,
  Calendar,
  Clock,
  CreditCard,
  Banknote,
  Smartphone,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Plus,
  ChevronRight,
  ArrowRight,
  ShoppingBag,
  Info,
  Trash2,
  Edit,
  Settings2,
  Tag,
  Ticket,
  Gift,
  UserCheck,
  Star,
  Sparkles,
} from "lucide-react";

interface CheckoutCleanerOption {
  id: number;
  fullName: string;
  phone: string | null;
  shopId: number | null;
  shopName: string;
  completedJobs: number;
  totalReviews: number;
  averageRating: number;
  busySlots: string[];
  isBusyAtTime: boolean;
}

interface AddressItem {
  id: number;
  receiverName: string;
  phone: string;
  detailAddress: string;
  province: string | null;
  district: string | null;
  ward: string | null;
  isDefault: boolean;
}

interface CartItemData {
  id: number | string;
  serviceId: number;
  title: string;
  priceStart: number;
  image: string;
  shopName: string;
  quantity: number;
  scheduledDate?: string;
  note?: string;
}

export default function CheckoutPage() {
  const router = useRouter();

  // Kiểm tra callback phản hồi từ cổng thanh toán VNPay
  useEffect(() => {
    if (typeof window === "undefined") return;
    const urlParams = new URLSearchParams(window.location.search);
    const vnpayStatus = urlParams.get("vnpay_status");
    const txnRef = urlParams.get("vnp_TxnRef");

    if (vnpayStatus === "success") {
      setIsSuccess(true);
      setPaymentMethod("VNPAY");
      if (txnRef) {
        setCreatedBookings([{ id: 1, bookingCode: txnRef, service: { title: "Dịch vụ đã thanh toán qua VNPay" }, totalPrice: 0 }]);
      }
    } else if (vnpayStatus === "failed") {
      setErrorMessage("Giao dịch qua VNPay không thành công hoặc đã bị hủy. Vui lòng thử lại!");
    }
  }, []);

  // User state
  const [currentUser, setCurrentUser] = useState<{ id: number; fullName: string; phone: string; email: string } | null>(null);
  const [loadingUser, setLoadingUser] = useState(true);

  // Address states
  const [addresses, setAddresses] = useState<AddressItem[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<number | null>(null);
  const [loadingAddresses, setLoadingAddresses] = useState(false);

  // Modal thêm địa chỉ nhanh
  const [showAddAddressModal, setShowAddAddressModal] = useState(false);
  const [newReceiverName, setNewReceiverName] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [newDetailAddress, setNewDetailAddress] = useState("");
  const [newWard, setNewWard] = useState("");
  const [newDistrict, setNewDistrict] = useState("");
  const [newProvince, setNewProvince] = useState("");
  const [newIsDefaultAddress, setNewIsDefaultAddress] = useState(false);
  const [isSavingAddress, setIsSavingAddress] = useState(false);

  // Cart / Items to checkout
  const [cartItems, setCartItems] = useState<CartItemData[]>([]);
  const [loadingCart, setLoadingCart] = useState(true);

  // Booking details
  const [scheduledDate, setScheduledDate] = useState(() => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    return tomorrow.toISOString().split("T")[0];
  });
  const [scheduledTime, setScheduledTime] = useState("09:00");
  const [customerNote, setCustomerNote] = useState("");
  const [availableCleaners, setAvailableCleaners] = useState<CheckoutCleanerOption[]>([]);
  const [loadingCleaners, setLoadingCleaners] = useState(false);
  const [selectedCleanerId, setSelectedCleanerId] = useState<number | null>(null);

  // Payment method
  const [paymentMethod, setPaymentMethod] = useState<"CASH" | "VNPAY">("CASH");

  // Submission states
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [isSuccess, setIsSuccess] = useState(false);
  const [createdBookings, setCreatedBookings] = useState<any[]>([]);

  // Voucher / Khuyến mãi states
  interface AppliedVoucher {
    id: number;
    code: string;
    title: string;
    description: string | null;
    discountType: "PERCENT" | "FIXED";
    discountValue: number;
    discountAmount: number;
  }
  const [voucherInput, setVoucherInput] = useState("");
  const [appliedVoucher, setAppliedVoucher] = useState<AppliedVoucher | null>(null);
  const [voucherError, setVoucherError] = useState("");
  const [voucherSuccess, setVoucherSuccess] = useState("");
  const [isApplyingVoucher, setIsApplyingVoucher] = useState(false);
  const [availableVouchers, setAvailableVouchers] = useState<any[]>([]);
  const [showVoucherList, setShowVoucherList] = useState(false);

  // Tải danh sách nhân viên thực hiện & lịch rảnh theo dịch vụ, ngày và giờ hẹn
  useEffect(() => {
    let cancelled = false;
    async function loadCleaners() {
      if (cartItems.length === 0) {
        setAvailableCleaners([]);
        return;
      }
      setLoadingCleaners(true);
      try {
        const serviceIds = Array.from(new Set(cartItems.map((c) => c.serviceId))).join(",");
        const res = await fetch(
          `/api/checkout/cleaners?serviceIds=${encodeURIComponent(serviceIds)}&date=${encodeURIComponent(
            scheduledDate
          )}&time=${encodeURIComponent(scheduledTime)}`
        );
        const data = await res.json();
        if (!cancelled && data.success) {
          const list: CheckoutCleanerOption[] = data.cleaners || [];
          setAvailableCleaners(list);
          // Nếu nhân viên đang chọn không còn nằm trong danh sách hoặc bận giờ mới -> reset về tự phân phối
          setSelectedCleanerId((prev) => {
            if (!prev) return null;
            const found = list.find((c) => c.id === prev);
            return found && !found.isBusyAtTime ? prev : null;
          });
        }
      } catch (err) {
        console.warn("Lỗi tải danh sách nhân viên:", err);
      } finally {
        if (!cancelled) setLoadingCleaners(false);
      }
    }
    loadCleaners();
    return () => {
      cancelled = true;
    };
  }, [cartItems, scheduledDate, scheduledTime]);

  // Lưu bảng giá các gói của từng dịch vụ để hiển thị trực tiếp trên giao diện
  const [servicePricingMap, setServicePricingMap] = useState<Record<number, { id: string; title: string; sub: string; price: number; unit: string }[]>>({});
  const [loadingPricingMap, setLoadingPricingMap] = useState(false);

  // Tải bảng giá cho tất cả dịch vụ trong giỏ
  useEffect(() => {
    async function loadAllPricingTables() {
      if (cartItems.length === 0) return;
      const idsToFetch = Array.from(new Set(cartItems.map((item) => item.serviceId))).filter(
        (id) => !servicePricingMap[id]
      );
      if (idsToFetch.length === 0) return;

      try {
        setLoadingPricingMap(true);
        const map: Record<number, any[]> = {};
        await Promise.all(
          idsToFetch.map(async (sid) => {
            try {
              const res = await fetch(`/api/dich-vu/${sid}`);
              const json = await res.json();
              if (json.success && json.data && Array.isArray(json.data.pricingTable)) {
                map[sid] = json.data.pricingTable;
              }
            } catch {}
          })
        );
        setServicePricingMap((prev) => ({ ...prev, ...map }));
      } finally {
        setLoadingPricingMap(false);
      }
    }
    loadAllPricingTables();
  }, [cartItems]);

  // Hàm chọn gói trực tiếp ngay trên trang checkout không cần modal
  const handleSelectOptionDirect = (itemId: number | string, serviceId: number, optionId: string) => {
    const options = servicePricingMap[serviceId] || [];
    const selectedOpt = options.find((o) => o.id === optionId);
    if (!selectedOpt) return;

    const updated = cartItems.map((item) => {
      if (item.id === itemId) {
        return {
          ...item,
          priceStart: selectedOpt.price,
          note: selectedOpt.title,
        };
      }
      return item;
    });

    setCartItems(updated);
    localStorage.setItem("cleanmate_cart", JSON.stringify(updated));
  };



  // Hàm xóa dịch vụ trực tiếp khỏi trang checkout
  const handleRemoveCartItem = async (id: number | string) => {
    const updated = cartItems.filter((item) => item.id !== id);
    setCartItems(updated);
    localStorage.setItem("cleanmate_cart", JSON.stringify(updated));

    if (typeof id === "number" || !isNaN(Number(id))) {
      try {
        await fetch(`/api/cart?itemId=${id}`, { method: "DELETE" });
      } catch {}
    }
  };

  // Hàm thay đổi số lượng item
  const handleUpdateItemQty = (id: number | string, delta: number) => {
    const updated = cartItems.map((item) => {
      if (item.id === id) {
        const newQty = Math.max(1, (item.quantity || 1) + delta);
        return { ...item, quantity: newQty };
      }
      return item;
    });
    setCartItems(updated);
    localStorage.setItem("cleanmate_cart", JSON.stringify(updated));
  };

  // 1. Kiểm tra xác thực & tải thông tin người dùng
  useEffect(() => {
    async function fetchUser() {
      try {
        const res = await fetch("/api/auth/me");
        const data = await res.json();
        if (data.authenticated && data.user) {
          setCurrentUser(data.user);
          setNewReceiverName(data.user.fullName || "");
          setNewPhone(data.user.phone || "");
        } else {
          // Chưa đăng nhập -> chuyển hướng login
          router.push("/login?redirect=/checkout");
        }
      } catch (err) {
        console.error("Lỗi lấy thông tin user:", err);
      } finally {
        setLoadingUser(false);
      }
    }
    fetchUser();
  }, [router]);

  // 2. Tải danh sách địa chỉ của người dùng
  const loadAddresses = async () => {
    try {
      setLoadingAddresses(true);
      const res = await fetch("/api/auth/profile/addresses");
      const data = await res.json();
      if (data.success && Array.isArray(data.addresses)) {
        setAddresses(data.addresses);
        // Chọn địa chỉ mặc định
        const defaultAddr = data.addresses.find((a: AddressItem) => a.isDefault);
        if (defaultAddr) {
          setSelectedAddressId(defaultAddr.id);
        } else if (data.addresses.length > 0) {
          setSelectedAddressId(data.addresses[0].id);
        }
      }
    } catch (err) {
      console.error("Lỗi tải địa chỉ:", err);
    } finally {
      setLoadingAddresses(false);
    }
  };

  useEffect(() => {
    if (currentUser) {
      loadAddresses();
    }
  }, [currentUser]);

  // 3. Tải giỏ hàng từ API (hoặc fallback localStorage)
  useEffect(() => {
    async function loadCartData() {
      try {
        setLoadingCart(true);
        const res = await fetch("/api/cart");
        const data = await res.json();

        if (data.success && Array.isArray(data.items) && data.items.length > 0) {
          setCartItems(data.items);
        } else {
          // Kiểm tra localStorage "cleanmate_cart" nếu có
          const local = localStorage.getItem("cleanmate_cart");
          if (local) {
            try {
              const parsed = JSON.parse(local);
              if (Array.isArray(parsed) && parsed.length > 0) {
                setCartItems(parsed);
              }
            } catch {
              // ignore
            }
          }
        }
      } catch (err) {
        console.error("Lỗi tải giỏ hàng:", err);
      } finally {
        setLoadingCart(false);
      }
    }
    loadCartData();
  }, []);

  // Xử lý thêm địa chỉ mới
  const handleAddNewAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newReceiverName.trim() || !newPhone.trim() || !newDetailAddress.trim()) {
      alert("Vui lòng điền đủ họ tên, số điện thoại và địa chỉ chi tiết");
      return;
    }

    try {
      setIsSavingAddress(true);
      const res = await fetch("/api/auth/profile/addresses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          receiverName: newReceiverName.trim(),
          phone: newPhone.trim(),
          detailAddress: newDetailAddress.trim(),
          province: newProvince.trim() || null,
          district: newDistrict.trim() || null,
          ward: newWard.trim() || null,
          isDefault: newIsDefaultAddress || addresses.length === 0,
        }),
      });
      const data = await res.json();
      if (data.success && data.address) {
        await loadAddresses();
        setSelectedAddressId(data.address.id);
        setNewReceiverName("");
        setNewPhone("");
        setNewDetailAddress("");
        setNewWard("");
        setNewDistrict("");
        setNewProvince("");
        setNewIsDefaultAddress(false);
        setShowAddAddressModal(false);
      } else {
        alert(data.message || "Không thể lưu địa chỉ");
      }
    } catch {
      alert("Lỗi kết nối khi lưu địa chỉ");
    } finally {
      setIsSavingAddress(false);
    }
  };

  // Tính tiền
  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(val);
  };

  const rawTotalAmount = cartItems.reduce((sum, item) => sum + (item.priceStart || 0) * (item.quantity || 1), 0);
  const discountAmount = appliedVoucher ? appliedVoucher.discountAmount : 0;
  const totalAmount = Math.max(0, rawTotalAmount - discountAmount);

  // Tải danh sách voucher khả dụng
  useEffect(() => {
    async function fetchVouchers() {
      try {
        const res = await fetch(`/api/promotions?orderTotal=${rawTotalAmount}`);
        const data = await res.json();
        if (data.success && Array.isArray(data.promotions)) {
          setAvailableVouchers(data.promotions);
        }
      } catch (err) {
        console.error("Lỗi tải vouchers:", err);
      }
    }
    fetchVouchers();
  }, [rawTotalAmount]);

  // Áp dụng voucher
  const handleApplyVoucher = async (codeToApply?: string) => {
    const code = (codeToApply || voucherInput).trim().toUpperCase();
    if (!code) {
      setVoucherError("Vui lòng nhập mã giảm giá");
      return;
    }

    try {
      setIsApplyingVoucher(true);
      setVoucherError("");
      setVoucherSuccess("");

      const res = await fetch("/api/promotions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code,
          orderTotal: rawTotalAmount,
        }),
      });

      const data = await res.json();
      if (data.success && data.voucher) {
        setAppliedVoucher(data.voucher);
        setVoucherSuccess(data.message || `Đã áp dụng mã [${data.voucher.code}]`);
        setVoucherInput("");
        setShowVoucherList(false);
      } else {
        setVoucherError(data.message || "Không thể áp dụng mã này");
        setAppliedVoucher(null);
      }
    } catch (err) {
      console.error(err);
      setVoucherError("Lỗi kết nối khi áp dụng voucher");
    } finally {
      setIsApplyingVoucher(false);
    }
  };

  const handleRemoveVoucher = () => {
    setAppliedVoucher(null);
    setVoucherSuccess("");
    setVoucherError("");
  };

  // Xử lý gửi đơn đặt lịch & thanh toán
  const handlePlaceOrder = async () => {
    setErrorMessage("");

    if (cartItems.length === 0) {
      setErrorMessage("Giỏ hàng đang trống. Vui lòng chọn dịch vụ trước khi thanh toán.");
      return;
    }

    const selectedAddr = addresses.find((a) => a.id === selectedAddressId);
    if (!selectedAddr) {
      setErrorMessage("Vui lòng chọn hoặc thêm địa chỉ nhận dịch vụ.");
      return;
    }

    try {
      setIsSubmitting(true);

      const fullAddressStr = [
        selectedAddr.detailAddress,
        selectedAddr.ward,
        selectedAddr.district,
        selectedAddr.province,
      ]
        .filter(Boolean)
        .join(", ");

      const payload = {
        items: cartItems.map((item) => ({
          serviceId: item.serviceId,
          quantity: item.quantity || 1,
          price: item.priceStart,
          scheduledDate: `${scheduledDate}T${scheduledTime}:00`,
          note: item.note || "",
        })),
        address: fullAddressStr,
        receiverName: selectedAddr.receiverName,
        phone: selectedAddr.phone,
        paymentMethod,
        customerNote,
        voucherCode: appliedVoucher ? appliedVoucher.code : undefined,
        cleanerId: selectedCleanerId,
      };

      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (data.success) {
        // Xóa giỏ hàng cục bộ nếu có
        localStorage.removeItem("cleanmate_cart");

        // Nếu thanh toán VNPay và có paymentUrl -> Chuyển hướng sang cổng thanh toán VNPay
        if (paymentMethod === "VNPAY" && data.paymentUrl) {
          window.location.href = data.paymentUrl;
          return;
        }

        setCreatedBookings(data.bookings || []);
        setIsSuccess(true);
      } else {
        setErrorMessage(data.message || "Đặt đơn không thành công. Vui lòng thử lại!");
      }
    } catch (err: any) {
      setErrorMessage(err.message || "Đã xảy ra lỗi kết nối khi đặt đơn");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loadingUser || loadingCart) {
    return (
      <div className="min-h-screen bg-white flex flex-col items-center justify-center">
        <Loader2 className="w-10 h-10 animate-spin text-blue-600 mb-3" />
        <p className="text-sm font-semibold text-slate-600">Đang khởi tạo thanh toán...</p>
      </div>
    );
  }

  // MÀN HÌNH ĐẶT ĐƠN THÀNH CÔNG
  if (isSuccess) {
    return (
      <div className="min-h-screen bg-white flex flex-col">
        <Header currentPath="/checkout" />
        <main className="max-w-3xl mx-auto px-4 py-16 w-full flex-1 flex flex-col items-center text-center">
          <div className="w-20 h-20 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mb-6 shadow-md shadow-emerald-500/20">
            <CheckCircle2 className="w-12 h-12" />
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 mb-2">
            Đặt lịch dịch vụ thành công!
          </h1>
          <p className="text-slate-600 text-sm max-w-md mb-8">
            Cảm ơn bạn đã lựa chọn CleanMate. Đơn đặt lịch của bạn đã được tiếp nhận và thông báo tới nhà cung cấp.
          </p>

          <div className="w-full bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 text-left shadow-sm mb-8 space-y-4">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <span className="text-xs text-slate-500 uppercase font-semibold">Hình thức thanh toán:</span>
              <span className="text-xs font-bold px-3 py-1 bg-blue-50 text-blue-700 rounded-full border border-blue-200">
                {paymentMethod === "CASH" && "Tiền mặt khi hoàn thành (COD)"}
                {paymentMethod === "VNPAY" && "Cổng VNPAY (Đã thanh toán)"}
              </span>
            </div>

            <div className="space-y-3">
              <span className="text-xs text-slate-500 uppercase font-semibold block">Các mã đơn dịch vụ:</span>
              {createdBookings.map((b) => (
                <div key={b.id} className="p-3 bg-slate-50 rounded-xl flex items-center justify-between border border-slate-100">
                  <div>
                    <span className="font-mono text-xs font-bold text-slate-900">{b.bookingCode}</span>
                    <span className="block text-xs text-slate-600 mt-0.5">{b.service?.title}</span>
                  </div>
                  <span className="text-sm font-extrabold text-blue-600">
                    {formatCurrency(Number(b.totalPrice))}
                  </span>
                </div>
              ))}
            </div>


          </div>

          <div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto">
            <Link
              href="/profile"
              className="px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm rounded-xl transition shadow-md shadow-blue-500/20"
            >
              Xem lịch sử đơn hàng
            </Link>
            <Link
              href="/"
              className="px-6 py-3 bg-white hover:bg-slate-100 text-slate-700 font-bold text-sm rounded-xl border border-slate-200 transition"
            >
              Quay lại Trang chủ
            </Link>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white text-slate-900 font-sans flex flex-col">
      <Header currentPath="/checkout" />

      {/* BREADCRUMB */}
      <div className="bg-slate-50 border-b border-slate-200/80 py-3.5">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center text-xs text-slate-500">
          <Link href="/" className="hover:text-blue-600 transition">Trang chủ</Link>
          <ChevronRight className="w-3.5 h-3.5 mx-2 text-slate-400" />
          <Link href="/cart" className="hover:text-blue-600 transition">Giỏ hàng</Link>
          <ChevronRight className="w-3.5 h-3.5 mx-2 text-slate-400" />
          <span className="font-semibold text-blue-600">Xác nhận đặt lịch & Thanh toán</span>
        </div>
      </div>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 w-full flex-1 bg-white">
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 mb-8">
          Xác nhận Đặt lịch & Thanh toán
        </h1>

        {errorMessage && (
          <div className="mb-6 p-4 bg-rose-50 border border-rose-200 rounded-2xl flex items-center gap-3 text-rose-700 text-sm">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* CỘT TRÁI: ĐỊA CHỈ, THỜI GIAN, PHƯƠNG THỨC THANH TOÁN (8 CỘT) */}
          <div className="lg:col-span-8 space-y-6">
            {/* KHỐI 1: ĐỊA CHỈ NHẬN DỊCH VỤ */}
            <div className="bg-white rounded-3xl border border-slate-200/80 p-6 sm:p-7 shadow-xs space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center font-bold">
                    <MapPin className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900">Địa chỉ thực hiện dịch vụ</h3>
                    <p className="text-xs text-slate-500">Chọn địa điểm để nhân viên đến phục vụ đúng hẹn</p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setShowAddAddressModal(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-purple-50 hover:bg-purple-100 text-purple-700 rounded-xl text-xs font-semibold border border-purple-200 transition cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Thêm địa chỉ mới</span>
                </button>
              </div>

              {loadingAddresses ? (
                <div className="py-6 text-center text-xs text-slate-400">Đang tải sổ địa chỉ...</div>
              ) : addresses.length === 0 ? (
                <div className="p-6 text-center border-2 border-dashed border-slate-200 rounded-2xl">
                  <p className="text-sm font-semibold text-slate-700 mb-2">Bạn chưa có địa chỉ nhận dịch vụ nào</p>
                  <button
                    type="button"
                    onClick={() => setShowAddAddressModal(true)}
                    className="px-4 py-2 bg-blue-600 text-white rounded-xl text-xs font-bold hover:bg-blue-700 transition"
                  >
                    + Thêm địa chỉ ngay
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {addresses.map((addr) => {
                    const isSelected = selectedAddressId === addr.id;
                    return (
                      <div
                        key={addr.id}
                        onClick={() => setSelectedAddressId(addr.id)}
                        className={`p-4 rounded-2xl border cursor-pointer transition relative flex flex-col justify-between ${
                          isSelected
                            ? "border-purple-500 bg-purple-50/20 shadow-xs ring-2 ring-purple-500/20"
                            : "border-slate-200 bg-slate-50/50 hover:bg-white"
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between mb-1.5">
                            <span className="font-bold text-sm text-slate-900">{addr.receiverName}</span>
                            {addr.isDefault && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-100 text-purple-700">
                                Mặc định
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-600 mb-1">
                            SĐT: <strong>{addr.phone}</strong>
                          </div>
                          <div className="text-xs text-slate-500 line-clamp-2">
                            {[addr.detailAddress, addr.ward, addr.district, addr.province].filter(Boolean).join(", ")}
                          </div>
                        </div>

                        <div className="mt-3 pt-2 border-t border-slate-200/50 flex items-center justify-end text-xs">
                          {isSelected ? (
                            <span className="text-purple-600 font-bold flex items-center gap-1">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Đã chọn
                            </span>
                          ) : (
                            <span className="text-slate-400">Nhấn để chọn</span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* KHỐI GIỮA: DANH SÁCH DỊCH VỤ - HIỂN THỊ TRỰC TIẾP CÁC GÓI ĐỂ CHỌN & SỬA XÓA */}
            <div className="bg-white rounded-3xl border border-slate-200/80 p-6 sm:p-7 shadow-xs space-y-4 font-sans">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between pb-3 border-b border-slate-100 gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
                    <ShoppingBag className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900">Chi tiết dịch vụ đã đặt</h3>
                    <p className="text-xs text-slate-500">Xem và chọn trực tiếp các gói tùy chọn, điều chỉnh số lượng hoặc xóa dịch vụ</p>
                  </div>
                </div>

                <Link
                  href="/dichvu"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700 bg-blue-50 px-3 py-1.5 rounded-xl border border-blue-200/80 transition self-start sm:self-auto"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Chọn thêm dịch vụ</span>
                </Link>
              </div>

              {cartItems.length === 0 ? (
                <div className="py-8 text-center border-2 border-dashed border-slate-100 rounded-2xl">
                  <ShoppingBag className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                  <p className="text-xs font-semibold text-slate-700">Chưa có dịch vụ nào trong đơn đặt lịch</p>
                  <Link
                    href="/dichvu"
                    className="inline-flex items-center gap-1 mt-3 px-4 py-1.5 bg-blue-600 text-white rounded-xl text-xs font-bold hover:bg-blue-700"
                  >
                    Khám phá dịch vụ
                  </Link>
                </div>
              ) : (
                <div className="space-y-4">
                  {cartItems.map((item) => {
                    const options = servicePricingMap[item.serviceId] || [];
                    return (
                      <div
                        key={item.id}
                        className="p-5 rounded-2xl border border-slate-200/90 bg-slate-50/40 hover:bg-white hover:border-slate-300 transition space-y-4"
                      >
                        {/* Header thông tin dịch vụ */}
                        <div className="flex flex-col sm:flex-row gap-4 justify-between items-start sm:items-center">
                          <div className="flex items-center gap-3.5 flex-1 min-w-0">
                            <div className="w-16 h-16 rounded-xl bg-slate-100 relative overflow-hidden shrink-0 border border-slate-200">
                              <Image
                                src={item.image || "https://images.unsplash.com/photo-1581578731548-c64695cc6952?auto=format&fit=crop&w=300&q=80"}
                                alt={item.title}
                                fill
                                className="object-cover"
                              />
                            </div>

                            <div className="min-w-0 flex-1">
                              <Link
                                href={`/dichvu/${item.serviceId}`}
                                className="font-bold text-sm text-slate-900 hover:text-blue-600 transition line-clamp-1"
                              >
                                {item.title}
                              </Link>

                              <div className="text-xs text-slate-500 mt-0.5">
                                Đối tác cung ứng: <strong className="text-slate-700">{item.shopName}</strong>
                              </div>

                              <div className="text-[11px] text-slate-500 mt-1 flex items-center gap-2">
                              </div>
                            </div>
                          </div>

                          {/* Bộ tăng giảm số lượng & Xóa */}
                          <div className="flex items-center justify-between sm:justify-end gap-3 w-full sm:w-auto pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-200/60">
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs text-slate-500 mr-1">SL:</span>
                              <button
                                type="button"
                                onClick={() => handleUpdateItemQty(item.id, -1)}
                                className="w-6 h-6 bg-white hover:bg-slate-100 border border-slate-200 rounded-md text-xs font-bold flex items-center justify-center cursor-pointer transition"
                              >
                                -
                              </button>
                              <span className="w-6 text-center font-bold text-xs text-slate-800">
                                {item.quantity || 1}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleUpdateItemQty(item.id, 1)}
                                className="w-6 h-6 bg-white hover:bg-slate-100 border border-slate-200 rounded-md text-xs font-bold flex items-center justify-center cursor-pointer transition"
                              >
                                +
                              </button>
                            </div>

                            <div className="text-right min-w-[100px]">
                              <span className="block font-black text-base text-blue-600">
                                {formatCurrency((item.priceStart || 0) * (item.quantity || 1))}
                              </span>
                            </div>

                            <button
                              type="button"
                              onClick={() => handleRemoveCartItem(item.id)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition cursor-pointer"
                              title="Xóa dịch vụ này"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        {/* DANH SÁCH CÁC GÓI TÙY CHỌN HIỂN THỊ TRỰC TIẾP ĐỂ BẤM CHỌN NGAY */}
                        {options.length > 0 && (
                          <div className="pt-3 border-t border-slate-200/70">
                            <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                              <Settings2 className="w-3.5 h-3.5 text-blue-600" />
                              <span>Các gói tùy chọn:</span>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                              {options.map((opt) => {
                                const isCurrentActive =
                                  item.note === opt.title ||
                                  (!item.note && item.priceStart === opt.price);

                                return (
                                  <div
                                    key={opt.id}
                                    onClick={() => handleSelectOptionDirect(item.id, item.serviceId, opt.id)}
                                    className={`p-2.5 rounded-xl border text-xs cursor-pointer transition flex flex-col justify-between gap-1 ${
                                      isCurrentActive
                                        ? "border-blue-600 bg-blue-50/70 text-blue-900 shadow-xs ring-1 ring-blue-500/30"
                                        : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50 text-slate-700"
                                    }`}
                                  >
                                    <div className="flex items-start justify-between gap-1">
                                      <span className="font-bold line-clamp-1">{opt.title}</span>
                                      {isCurrentActive && (
                                        <CheckCircle2 className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                                      )}
                                    </div>

                                    {opt.sub && (
                                      <span className="text-[10px] text-slate-500 line-clamp-1">{opt.sub}</span>
                                    )}

                                    <div className="text-right font-extrabold text-blue-600 pt-0.5">
                                      {formatCurrency(opt.price)}
                                      <span className="text-[10px] font-normal text-slate-400 ml-0.5">{opt.unit}</span>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* KHỐI 2: THỜI GIAN THỰC HIỆN DỊCH VỤ */}
            <div className="bg-white rounded-3xl border border-slate-200/80 p-6 sm:p-7 shadow-xs space-y-4">
              <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
                <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
                  <Calendar className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Ấn định thời gian làm việc</h3>
                  <p className="text-xs text-slate-500">Khung giờ kỹ thuật viên hoặc nhân viên dọn dẹp sẽ có mặt</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-2">
                    Ngày dọn dẹp / thực hiện <span className="text-rose-500">*</span>
                  </label>
                  <DateInputVN
                    value={scheduledDate}
                    min={new Date().toISOString().split("T")[0]}
                    onChange={(val) => setScheduledDate(val)}
                    placeholder="dd/mm/yyyy"
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-2">
                    Khung giờ bắt đầu <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <select
                      value={scheduledTime}
                      onChange={(e) => setScheduledTime(e.target.value)}
                      className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition cursor-pointer"
                    >
                      {[
                        { val: "08:00", label: "08:00 Sáng" },
                        { val: "09:00", label: "09:00 Sáng" },
                        { val: "10:00", label: "10:00 Sáng" },
                        { val: "13:30", label: "13:30 Chiều" },
                        { val: "14:30", label: "14:30 Chiều" },
                        { val: "16:00", label: "16:00 Chiều" },
                        { val: "18:00", label: "18:00 Tối" },
                      ].map((slot) => {
                        const selectedCleaner = selectedCleanerId
                          ? availableCleaners.find((c) => c.id === selectedCleanerId)
                          : null;
                        const [sh, sm] = slot.val.split(":").map(Number);
                        const slotMins = sh * 60 + sm;
                        const isSlotBusy = selectedCleaner
                          ? selectedCleaner.busySlots.some((bs) => {
                              const [bh, bm] = bs.split(":").map(Number);
                              return Math.abs(bh * 60 + bm - slotMins) < 120;
                            })
                          : false;

                        return (
                          <option key={slot.val} value={slot.val} disabled={isSlotBusy}>
                            {slot.label}
                            {isSlotBusy ? " (Đã có người đặt - Không thể chọn)" : ""}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                </div>
              </div>

              {/* CHỌN NHÂN VIÊN THỰC HIỆN (TÙY CHỌN) */}
              <div className="pt-2 space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider">
                    Chọn nhân viên thực hiện (Tùy chọn)
                  </label>
                  <span className="text-[11px] text-slate-500">
                    {availableCleaners.length} nhân viên của công ty
                  </span>
                </div>

                {/* Mặc định: Để công ty tự phân phối */}
                <button
                  type="button"
                  onClick={() => setSelectedCleanerId(null)}
                  className={`w-full text-left p-3.5 rounded-2xl border-2 transition flex items-center justify-between gap-3 cursor-pointer ${
                    selectedCleanerId === null
                      ? "border-blue-600 bg-blue-50/60"
                      : "border-slate-200 hover:border-slate-300 bg-white"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
                      <Sparkles className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-slate-900">
                        Để công ty tự phân phối nhân viên phù hợp nhất
                      </div>
                      <div className="text-xs text-slate-500">
                        Công ty sẽ điều phối nhân viên rảnh lịch gần khu vực của bạn
                      </div>
                    </div>
                  </div>
                  <div
                    className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                      selectedCleanerId === null ? "border-blue-600" : "border-slate-300"
                    }`}
                  >
                    {selectedCleanerId === null && <div className="w-2.5 h-2.5 rounded-full bg-blue-600" />}
                  </div>
                </button>

                {/* Danh sách nhân viên của công ty */}
                {loadingCleaners ? (
                  <div className="py-3 text-xs text-slate-400 flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                    <span>Đang kiểm tra lịch rảnh của nhân viên...</span>
                  </div>
                ) : availableCleaners.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-60 overflow-y-auto pr-1">
                    {availableCleaners.map((cl) => {
                      const isSelected = selectedCleanerId === cl.id;
                      return (
                        <button
                          key={cl.id}
                          type="button"
                          disabled={cl.isBusyAtTime}
                          onClick={() => setSelectedCleanerId(cl.id)}
                          className={`text-left p-3 rounded-2xl border-2 transition flex items-start gap-2.5 ${
                            cl.isBusyAtTime
                              ? "border-slate-100 bg-slate-50 opacity-60 cursor-not-allowed"
                              : isSelected
                                ? "border-blue-600 bg-blue-50/50 cursor-pointer"
                                : "border-slate-200 hover:border-blue-300 bg-white cursor-pointer"
                          }`}
                        >
                          <div className="w-9 h-9 rounded-xl bg-indigo-100 text-indigo-700 font-bold text-sm flex items-center justify-center shrink-0">
                            {cl.fullName.charAt(0).toUpperCase()}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-xs font-bold text-slate-900 truncate">
                                {cl.fullName}
                              </span>
                              <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-amber-600 shrink-0">
                                <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                                {cl.averageRating}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 truncate mt-0.5">
                              {cl.shopName} • {cl.completedJobs} đơn xong
                            </div>
                            <div className="mt-1">
                              {cl.isBusyAtTime ? (
                                <span className="inline-block px-2 py-0.5 rounded-full bg-rose-50 text-rose-600 text-[10px] font-semibold">
                                  Đã có người đặt ({scheduledTime}) - Không thể chọn
                                </span>
                              ) : (
                                <span className="inline-block px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-semibold">
                                  Rảnh lúc {scheduledTime}
                                  {cl.busySlots.length > 0 ? ` (Đã có lịch: ${cl.busySlots.join(", ")})` : ""}
                                </span>
                              )}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                ) : null}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-2">
                  Ghi chú cho nhân viên (tùy chọn)
                </label>
                <textarea
                  value={customerNote}
                  onChange={(e) => setCustomerNote(e.target.value)}
                  placeholder="Ví dụ: Nhà có chuông bấm lầu 2, mang thêm máy hút bụi lớn, nhà có nuôi mèo..."
                  rows={2}
                  className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-800 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition"
                />
              </div>
            </div>

            {/* KHỐI 3: PHƯƠNG THỨC THANH TOÁN */}
            <div className="bg-white rounded-3xl border border-slate-200/80 p-6 sm:p-7 shadow-xs space-y-4">
              <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
                <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
                  <CreditCard className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Phương thức thanh toán</h3>
                  <p className="text-xs text-slate-500">Linh hoạt lựa chọn trả trước online hoặc tiền mặt sau nghiệm thu</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {/* 1. Tiền mặt COD */}
                <div
                  onClick={() => setPaymentMethod("CASH")}
                  className={`p-4 rounded-2xl border cursor-pointer transition flex items-start gap-3.5 ${
                    paymentMethod === "CASH"
                      ? "border-emerald-500 bg-emerald-50/20 shadow-xs ring-2 ring-emerald-500/20"
                      : "border-slate-200 bg-slate-50/50 hover:bg-white"
                  }`}
                >
                  <div className="w-11 h-11 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                    <Banknote className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="font-bold text-sm text-slate-900">Tiền mặt khi hoàn thành (COD)</div>
                    <div className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                      Thanh toán trực tiếp cho nhân viên dọn dẹp sau khi nghiệm thu hài lòng chất lượng
                    </div>
                  </div>
                </div>

                {/* 2. Cổng VNPAY */}
                <div
                  onClick={() => setPaymentMethod("VNPAY")}
                  className={`p-4 rounded-2xl border cursor-pointer transition flex items-start gap-3.5 ${
                    paymentMethod === "VNPAY"
                      ? "border-blue-500 bg-blue-50/20 shadow-xs ring-2 ring-blue-500/20"
                      : "border-slate-200 bg-slate-50/50 hover:bg-white"
                  }`}
                >
                  <div className="w-11 h-11 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 font-black text-xs tracking-wider shadow-sm shadow-blue-500/20">
                    VNPAY
                  </div>
                  <div>
                    <div className="font-bold text-sm text-slate-900 flex items-center gap-1.5">
                      <span>Thanh toán online VNPAY</span>
                      <span className="text-[10px] font-bold px-1.5 py-0.2 bg-blue-100 text-blue-700 rounded">QR / Thẻ</span>
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                      Quét mã VNPAY-QR qua ứng dụng ngân hàng, thẻ ATM, Visa, Mastercard hoặc JCB
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* CỘT PHẢI: TỔNG KẾT ĐƠN HÀNG & NÚT ĐẶT LỊCH (4 CỘT - STICKY) */}
          <div className="lg:col-span-4 sticky top-28 space-y-4">
            <div className="bg-white rounded-3xl border border-slate-200/80 p-6 shadow-sm">
              <h2 className="text-lg font-bold text-slate-900 mb-4 pb-3 border-b border-slate-100 flex items-center gap-2">
                <ShoppingBag className="w-5 h-5 text-blue-600" />
                <span>Dịch vụ đã chọn ({cartItems.length})</span>
              </h2>

              {cartItems.length === 0 ? (
                <div className="py-8 text-center text-slate-400 text-xs">
                  Chưa có dịch vụ nào trong giỏ hàng.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto space-y-3 pb-3 mb-4">
                  {cartItems.map((item, idx) => (
                    <div key={idx} className="pt-3 first:pt-0 flex items-center gap-3">
                      <div className="w-12 h-12 rounded-xl bg-slate-100 relative overflow-hidden shrink-0 border border-slate-200">
                        <Image
                          src={item.image || "https://images.unsplash.com/photo-1581578731548-c64695cc6952?auto=format&fit=crop&w=300&q=80"}
                          alt={item.title}
                          fill
                          className="object-cover"
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <h4 className="text-xs font-bold text-slate-800 line-clamp-1">{item.title}</h4>
                        <div className="text-[11px] text-slate-400">Shop: {item.shopName}</div>
                        <div className="text-xs font-bold text-blue-600 mt-0.5">
                          {formatCurrency(item.priceStart)} x {item.quantity || 1}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* KHỐI NHẬP & CHỌN MÃ GIẢM GIÁ (VOUCHER) */}
              <div className="pt-3 border-t border-slate-100 space-y-3 mb-4">
                <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                  <div className="flex items-center gap-1.5 text-blue-600">
                    <Ticket className="w-4 h-4" />
                    <span>Mã ưu đãi & Voucher</span>
                  </div>
                  {availableVouchers.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowVoucherList(!showVoucherList)}
                      className="text-[11px] text-blue-600 hover:text-blue-700 font-semibold cursor-pointer underline"
                    >
                      {showVoucherList ? "Ẩn danh sách" : `Xem voucher (${availableVouchers.length})`}
                    </button>
                  )}
                </div>

                {/* Form nhập mã */}
                {!appliedVoucher ? (
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <Tag className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={voucherInput}
                        onChange={(e) => {
                          setVoucherInput(e.target.value.toUpperCase());
                          setVoucherError("");
                        }}
                        placeholder="Nhập mã (VD: CHAOHAT2026)"
                        className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono uppercase text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-blue-600 outline-none transition"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={isApplyingVoucher || !voucherInput.trim()}
                      onClick={() => handleApplyVoucher()}
                      className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs transition disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer shrink-0 shadow-xs"
                    >
                      {isApplyingVoucher ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "Áp dụng"}
                    </button>
                  </div>
                ) : (
                  <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Gift className="w-4 h-4 text-emerald-600" />
                      <div>
                        <div className="font-mono font-bold text-xs text-emerald-800">
                          {appliedVoucher.code}
                        </div>
                        <div className="text-[11px] text-emerald-600">
                          Giảm -{formatCurrency(appliedVoucher.discountAmount)}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleRemoveVoucher}
                      className="text-xs text-rose-500 hover:text-rose-700 font-bold px-2 py-1 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                    >
                      Gỡ mã
                    </button>
                  </div>
                )}

                {/* Thông báo voucher */}
                {voucherError && (
                  <div className="text-[11px] text-rose-600 font-medium bg-rose-50 p-2 rounded-lg border border-rose-100">
                    {voucherError}
                  </div>
                )}
                {voucherSuccess && !appliedVoucher && (
                  <div className="text-[11px] text-emerald-600 font-medium bg-emerald-50 p-2 rounded-lg border border-emerald-100">
                    {voucherSuccess}
                  </div>
                )}

                {/* Danh sách voucher gợi ý */}
                {showVoucherList && availableVouchers.length > 0 && (
                  <div className="space-y-2 max-h-48 overflow-y-auto pt-1">
                    {availableVouchers.map((v) => (
                      <div
                        key={v.id}
                        className={`p-2.5 rounded-xl border transition text-left ${
                          v.isEligible
                            ? "border-blue-200 bg-blue-50/40 hover:bg-blue-50"
                            : "border-slate-200 bg-slate-50 opacity-60"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono font-bold text-xs text-blue-700 bg-white px-2 py-0.5 rounded border border-blue-200">
                            {v.code}
                          </span>
                          {v.isEligible ? (
                            <button
                              type="button"
                              onClick={() => handleApplyVoucher(v.code)}
                              className="text-xs font-bold text-blue-600 hover:text-blue-800 cursor-pointer"
                            >
                              Áp dụng
                            </button>
                          ) : (
                            <span className="text-[10px] text-slate-400">Chưa đủ điều kiện</span>
                          )}
                        </div>
                        <div className="font-bold text-xs text-slate-800 mt-1">{v.title}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          Đơn tối thiểu: {formatCurrency(v.minOrderValue)}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-3 pt-3 border-t border-slate-100 text-xs text-slate-600 mb-5">
                <div className="flex justify-between">
                  <span>Tạm tính</span>
                  <span className="font-semibold text-slate-900">{formatCurrency(rawTotalAmount)}</span>
                </div>
                {appliedVoucher && (
                  <div className="flex justify-between text-emerald-600 font-bold">
                    <span>Giảm giá ({appliedVoucher.code})</span>
                    <span>-{formatCurrency(appliedVoucher.discountAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>Phí dịch vụ CleanMate</span>
                  <span className="font-semibold text-emerald-600">Miễn phí</span>
                </div>
                <div className="flex justify-between">
                  <span>Thời gian thực hiện</span>
                  <span className="font-semibold text-slate-900">{formatDateVN(scheduledDate)} ({scheduledTime})</span>
                </div>
                <div className="flex justify-between">
                  <span>Nhân viên thực hiện</span>
                  <span className="font-semibold text-blue-600 flex items-center gap-1">
                    <UserCheck className="w-3.5 h-3.5" />
                    {selectedCleanerId
                      ? availableCleaners.find((c) => c.id === selectedCleanerId)?.fullName || "Đã chọn"
                      : "Công ty tự phân phối"}
                  </span>
                </div>
              </div>

              <div className="flex items-baseline justify-between pt-4 border-t border-slate-100 mb-6">
                <span className="text-sm font-bold text-slate-900">Tổng thanh toán</span>
                <span className="text-2xl font-black text-blue-600">{formatCurrency(totalAmount)}</span>
              </div>

              <button
                type="button"
                disabled={isSubmitting || cartItems.length === 0}
                onClick={handlePlaceOrder}
                className="w-full py-4 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl transition shadow-lg shadow-blue-500/30 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span>Đang xử lý đơn đặt...</span>
                  </>
                ) : (
                  <>
                    <span>Xác nhận Đặt lịch ngay</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>

              <div className="mt-4 flex items-start gap-2 bg-slate-50 rounded-xl p-3 border border-slate-100">
                <ShieldCheck className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Cam kết bảo hành chất lượng 100%. Nhân viên có chứng chỉ nghiệp vụ và lý lịch tư pháp rõ ràng.
                </p>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* MODAL THÊM ĐỊA CHỈ NHANH */}
      {showAddAddressModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-lg rounded-3xl p-6 sm:p-7 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-bold text-base text-slate-900 flex items-center gap-2">
                <MapPin className="w-5 h-5 text-purple-600" />
                <span>Thêm địa chỉ nhận dịch vụ</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowAddAddressModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-100"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleAddNewAddress} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tên người nhận *
                  </label>
                  <input
                    type="text"
                    required
                    value={newReceiverName}
                    onChange={(e) => setNewReceiverName(e.target.value)}
                    placeholder="Nguyễn Văn A"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 outline-none focus:border-purple-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Số điện thoại *
                  </label>
                  <input
                    type="tel"
                    required
                    value={newPhone}
                    onChange={(e) => setNewPhone(e.target.value)}
                    placeholder="0901234567"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 outline-none focus:border-purple-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Địa chỉ chi tiết (Số nhà, đường, toà nhà, căn hộ) *
                </label>
                <input
                  type="text"
                  required
                  value={newDetailAddress}
                  onChange={(e) => setNewDetailAddress(e.target.value)}
                  placeholder="Số 123, Đường ABC, P.1002 Tòa S2.01"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 outline-none focus:border-purple-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Phường / Xã
                  </label>
                  <input
                    type="text"
                    value={newWard}
                    onChange={(e) => setNewWard(e.target.value)}
                    placeholder="Phường Bến Nghé"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 outline-none focus:border-purple-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Quận / Huyện
                  </label>
                  <input
                    type="text"
                    value={newDistrict}
                    onChange={(e) => setNewDistrict(e.target.value)}
                    placeholder="Quận 1"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 outline-none focus:border-purple-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tỉnh / TP
                  </label>
                  <input
                    type="text"
                    value={newProvince}
                    onChange={(e) => setNewProvince(e.target.value)}
                    placeholder="TP. Hồ Chí Minh"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 outline-none focus:border-purple-600"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2.5 pt-1 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={newIsDefaultAddress}
                  onChange={(e) => setNewIsDefaultAddress(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-purple-600 focus:ring-purple-500"
                />
                <span className="text-xs font-medium text-slate-700">
                  Đặt làm địa chỉ nhận dịch vụ mặc định
                </span>
              </label>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddAddressModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isSavingAddress}
                  className="px-5 py-2 bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold rounded-xl shadow-xs flex items-center gap-2"
                >
                  {isSavingAddress ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                  <span>Lưu địa chỉ</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <Footer />
    </div>
  );
}
