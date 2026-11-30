"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { formatDateTimeVN } from "@/src/lib/date-utils";
import { parseReportReason } from "@/src/lib/report-utils";
import {
  AlertTriangle,
  CalendarCheck,
  Loader2,
  MessageSquare,
  Search,
  Send,
  ShieldCheck,
  UserCheck,
  Users,
} from "lucide-react";

interface PeerInfo {
  id: number;
  fullName: string;
  role: string;
  image?: string | null;
  phone?: string | null;
}

interface ConversationSummary {
  id: number;
  bookingId: number | null;
  reportId: number | null;
  contextLabel: string | null;
  updatedAt: string;
  peer: PeerInfo | null;
  booking: {
    id: number;
    bookingCode: string;
    status: string;
    serviceTitle: string;
  } | null;
  report: {
    id: number;
    type: string;
    status: string;
    reason: string;
  } | null;
  lastMessage: {
    content: string;
    senderId: number;
    createdAt: string;
  } | null;
  unreadCount: number;
}

interface AvailableContact {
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

interface ChatMessageItem {
  id: number;
  content: string;
  senderId: number;
  senderName: string;
  senderRole: string;
  isRead: boolean;
  createdAt: string;
}

const ROLE_BADGE: Record<string, { label: string; cls: string }> = {
  ADMIN: { label: "Admin", cls: "bg-rose-50 text-rose-700 border-rose-200" },
  STAFF: { label: "Staff", cls: "bg-indigo-50 text-indigo-700 border-indigo-200" },
  PROVIDER: { label: "Nhà cung cấp", cls: "bg-purple-50 text-purple-700 border-purple-200" },
  CLEANER: { label: "Nhân viên dọn", cls: "bg-teal-50 text-teal-700 border-teal-200" },
  CUSTOMER: { label: "Khách hàng", cls: "bg-blue-50 text-blue-700 border-blue-200" },
};

export default function ChatCenter({
  initialConversationId = null,
  className = "h-[calc(100vh-152px)] min-h-[600px]",
}: {
  initialConversationId?: number | null;
  className?: string;
}) {
  const [currentUserId, setCurrentUserId] = useState<number | null>(null);
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [availableContacts, setAvailableContacts] = useState<AvailableContact[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");

  const [activeConvId, setActiveConvId] = useState<number | null>(initialConversationId);
  const [activeConvMeta, setActiveConvMeta] = useState<{
    contextLabel: string | null;
    peer: PeerInfo | null;
    booking: {
      id: number;
      bookingCode: string;
      status: string;
      scheduledDate: string;
      totalPrice: number;
      address: string;
      note: string | null;
      serviceTitle: string;
      shopName: string;
      customerName: string;
      cleanerName: string | null;
    } | null;
    report: {
      id: number;
      type: string;
      status: string;
      reason: string;
      adminNote: string | null;
      createdAt: string;
      reporterName: string;
    } | null;
  } | null>(null);
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);

  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [startingKey, setStartingKey] = useState<string | null>(null);
  const [sidebarWidth, setSidebarWidth] = useState<number>(360);
  const [isResizing, setIsResizing] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const handleStartResize = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = sidebarWidth;
    setIsResizing(true);
    document.body.style.userSelect = "none";
    document.body.style.cursor = "col-resize";

    const handlePointerMove = (moveEvt: PointerEvent) => {
      const containerWidth = containerRef.current?.clientWidth || 1200;
      const maxWidth = Math.max(360, Math.min(640, Math.floor(containerWidth * 0.65)));
      const nextWidth = Math.min(maxWidth, Math.max(240, startWidth + (moveEvt.clientX - startX)));
      setSidebarWidth(nextWidth);
    };

    const handlePointerUp = () => {
      setIsResizing(false);
      document.body.style.userSelect = "";
      document.body.style.cursor = "";
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
  };

  const fetchList = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoadingList(true);
      const res = await fetch("/api/chat", { cache: "no-store" });
      const json = await res.json();
      if (json.success) {
        setCurrentUserId(json.currentUser?.id ?? null);
        setConversations(json.conversations || []);
        setAvailableContacts(json.availableContacts || []);
      }
    } catch (e) {
      console.error("Lỗi tải danh sách chat:", e);
    } finally {
      if (!silent) setLoadingList(false);
    }
  }, []);

  const fetchMessages = useCallback(async (convId: number, silent = false) => {
    try {
      if (!silent) setLoadingMessages(true);
      const res = await fetch(`/api/chat/${convId}`, { cache: "no-store" });
      const json = await res.json();
      if (json.success) {
        setActiveConvMeta({
          contextLabel: json.conversation?.contextLabel || null,
          peer: json.conversation?.peer || null,
          booking: json.conversation?.booking || null,
          report: json.conversation?.report || null,
        });
        setMessages(json.messages || []);
      }
    } catch (e) {
      console.error("Lỗi tải tin nhắn:", e);
    } finally {
      if (!silent) setLoadingMessages(false);
    }
  }, []);

  useEffect(() => {
    fetchList(false);
  }, [fetchList]);

  useEffect(() => {
    if (activeConvId) {
      fetchMessages(activeConvId, false);
    }
  }, [activeConvId, fetchMessages]);

  // Auto-poll mỗi 4 giây để đồng bộ tin nhắn real-time
  useEffect(() => {
    const interval = window.setInterval(() => {
      fetchList(true);
      if (activeConvId) {
        fetchMessages(activeConvId, true);
      }
    }, 4000);
    return () => window.clearInterval(interval);
  }, [activeConvId, fetchList, fetchMessages]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, activeConvId]);

  const handleStartContactChat = async (contact: AvailableContact) => {
    try {
      setStartingKey(contact.key);
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: contact.type,
          bookingId: contact.bookingId,
          reportId: contact.reportId,
          targetUserId: contact.targetUserId,
        }),
      });
      const json = await res.json();
      if (json.success && json.conversationId) {
        setActiveConvId(json.conversationId);
        await fetchList(true);
      } else {
        alert(json.message || "Không thể mở cuộc trò chuyện");
      }
    } catch {
      alert("Lỗi kết nối máy chủ");
    } finally {
      setStartingKey(null);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConvId || !draft.trim() || sending) return;
    const contentToSend = draft.trim();
    setDraft("");
    setSending(true);
    try {
      const res = await fetch(`/api/chat/${activeConvId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: contentToSend }),
      });
      const json = await res.json();
      if (json.success && json.message) {
        setMessages((prev) => [...prev, json.message]);
        fetchList(true);
      } else {
        setDraft(contentToSend);
        alert(json.message || "Gửi tin nhắn thất bại");
      }
    } catch {
      setDraft(contentToSend);
      alert("Lỗi kết nối khi gửi tin nhắn");
    } finally {
      setSending(false);
    }
  };

  const unifiedItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const items: Array<
      | { kind: "conv"; conv: ConversationSummary }
      | { kind: "contact"; contact: AvailableContact }
    > = conversations.map((conv) => ({ kind: "conv", conv }));

    for (const contact of availableContacts) {
      const alreadyExists = conversations.some((conv) => {
        if (contact.type === "BOOKING" && contact.bookingId) {
          return conv.bookingId === contact.bookingId;
        }
        if (contact.type === "REPORT" && contact.reportId) {
          return conv.reportId === contact.reportId && conv.peer?.id === contact.targetUserId;
        }
        if (contact.type === "PROVIDER_CLEANER") {
          return !conv.bookingId && !conv.reportId && conv.peer?.id === contact.targetUserId;
        }
        return false;
      });
      if (!alreadyExists) {
        items.push({ kind: "contact", contact });
      }
    }

    if (!q) return items;
    return items.filter((item) => {
      if (item.kind === "conv") {
        const c = item.conv;
        return (
          (c.peer?.fullName || "").toLowerCase().includes(q) ||
          (c.contextLabel || "").toLowerCase().includes(q) ||
          (c.lastMessage?.content || "").toLowerCase().includes(q)
        );
      }
      return (
        item.contact.title.toLowerCase().includes(q) ||
        item.contact.subtitle.toLowerCase().includes(q)
      );
    });
  }, [conversations, availableContacts, searchQuery]);

  return (
    <div
      ref={containerRef}
      style={{ "--chat-sidebar-w": `${sidebarWidth}px` } as React.CSSProperties}
      className={`bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden flex flex-col lg:flex-row ${className}`}
    >
      {/* CỘT TRÁI: DANH SÁCH HỘI THOẠI & LIÊN HỆ HỢP LỆ */}
      <div className="w-full lg:w-[var(--chat-sidebar-w)] lg:shrink-0 border-b lg:border-b-0 flex flex-col min-h-0 max-h-72 lg:max-h-none lg:h-full bg-slate-50/40 overflow-hidden">
        <div className="p-4 border-b border-slate-200 bg-white space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-blue-600" />
              <span>Tin nhắn ({unifiedItems.length})</span>
            </h2>
          </div>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm tên, mã đơn, khiếu nại..."
              className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs outline-none focus:border-blue-600"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
          {loadingList ? (
            <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-400">
              <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
              <span>Đang tải...</span>
            </div>
          ) : unifiedItems.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-400">
              Chưa có cuộc trò chuyện nào (cần có đơn hàng, đơn khiếu nại, hoặc nhân sự cùng công ty).
            </div>
          ) : (
            unifiedItems.map((item) => {
              if (item.kind === "conv") {
                const conv = item.conv;
                const roleUi =
                  ROLE_BADGE[conv.peer?.role || "CUSTOMER"] || ROLE_BADGE.CUSTOMER;
                const isActive = activeConvId === conv.id;
                return (
                  <button
                    key={`conv-${conv.id}`}
                    type="button"
                    onClick={() => setActiveConvId(conv.id)}
                    className={`w-full text-left p-3.5 transition flex items-start gap-3 cursor-pointer ${
                      isActive
                        ? "bg-blue-50/90 border-l-4 border-blue-600"
                        : "hover:bg-white"
                    }`}
                  >
                    <div className="w-9 h-9 rounded-xl bg-blue-600 text-white font-bold text-xs flex items-center justify-center shrink-0">
                      {(conv.peer?.fullName || "U").charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-xs font-bold text-slate-900 truncate">
                          {conv.peer?.fullName || "Người dùng"}
                        </span>
                        {conv.unreadCount > 0 && (
                          <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-bold shrink-0">
                            {conv.unreadCount}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span
                          className={`px-1.5 py-0.2 rounded text-[9px] font-bold border whitespace-nowrap ${roleUi.cls}`}
                        >
                          {roleUi.label}
                        </span>
                        {conv.contextLabel && (
                          <span className="text-[10px] text-slate-500 truncate">
                            {conv.contextLabel}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate mt-1">
                        {conv.lastMessage
                          ? conv.lastMessage.content
                          : "Nhấn để bắt đầu nhắn tin"}
                      </div>
                    </div>
                  </button>
                );
              }

              const contact = item.contact;
              const roleUi =
                ROLE_BADGE[contact.targetRole] || ROLE_BADGE.CUSTOMER;
              return (
                <button
                  key={contact.key}
                  type="button"
                  disabled={startingKey === contact.key}
                  onClick={() => handleStartContactChat(contact)}
                  className="w-full text-left p-3.5 hover:bg-white transition flex items-start gap-3 cursor-pointer disabled:opacity-50"
                >
                  <div className="w-9 h-9 rounded-xl bg-slate-200 text-slate-700 flex items-center justify-center shrink-0">
                    {contact.type === "REPORT" ? (
                      <AlertTriangle className="w-4 h-4 text-rose-600" />
                    ) : contact.type === "BOOKING" ? (
                      <CalendarCheck className="w-4 h-4 text-blue-600" />
                    ) : (
                      <Users className="w-4 h-4 text-teal-600" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold text-slate-900 truncate">
                        {contact.title}
                      </span>
                      <span
                        className={`px-1.5 py-0.2 rounded text-[9px] font-bold border whitespace-nowrap ${roleUi.cls}`}
                      >
                        {roleUi.label}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 truncate mt-0.5">
                      {contact.subtitle}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* THANH KÉO ĐIỀU CHỈNH ĐỘ RỘNG GIỮA 2 CỘT */}
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Kéo để thay đổi độ rộng danh sách tin nhắn"
        onPointerDown={handleStartResize}
        className={`hidden lg:flex w-1.5 shrink-0 cursor-col-resize items-center justify-center transition-colors select-none group ${
          isResizing
            ? "bg-blue-500"
            : "bg-slate-200 hover:bg-blue-400"
        }`}
        title="Kéo sang trái/phải để thay đổi kích thước"
      >
        <div
          className={`w-0.5 h-10 rounded-full transition-colors ${
            isResizing ? "bg-white" : "bg-slate-400 group-hover:bg-white"
          }`}
        />
      </div>

      {/* CỘT PHẢI: KHUNG TIN NHẮN */}
      <div className="flex-1 min-w-0 flex flex-col min-h-0 h-full bg-white overflow-hidden">
        {!activeConvId ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center p-8 text-slate-400 space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <MessageSquare className="w-7 h-7" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-700">
                Chọn một cuộc trò chuyện để bắt đầu
              </h3>
              <p className="text-xs text-slate-400 mt-1 max-w-sm">
                Hỗ trợ trao đổi trực tiếp giữa Khách hàng ↔ Nhân viên dọn dẹp (theo đơn hàng),
                Người dùng ↔ Admin (khi có khiếu nại), và Nhà cung cấp ↔ Nhân viên công ty.
              </p>
            </div>
          </div>
        ) : (
          <>
            {/* HEADER */}
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50/50 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-blue-600 text-white font-bold text-sm flex items-center justify-center shrink-0">
                  {(activeConvMeta?.peer?.fullName || "U").charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-slate-900 truncate">
                      {activeConvMeta?.peer?.fullName || "Đang tải..."}
                    </h3>
                    {activeConvMeta?.peer?.role && (
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          (
                            ROLE_BADGE[activeConvMeta.peer.role] ||
                            ROLE_BADGE.CUSTOMER
                          ).cls
                        }`}
                      >
                        {
                          (
                            ROLE_BADGE[activeConvMeta.peer.role] ||
                            ROLE_BADGE.CUSTOMER
                          ).label
                        }
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 truncate mt-0.5">
                    {activeConvMeta?.contextLabel || "Hội thoại trực tiếp"}
                    {activeConvMeta?.peer?.phone
                      ? ` • SĐT: ${activeConvMeta.peer.phone}`
                      : ""}
                  </p>
                </div>
              </div>
              <div className="hidden sm:flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Đã kết nối</span>
              </div>
            </div>

            {/* DANH SÁCH TIN NHẮN */}
            <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-3 bg-slate-50/40">
              {/* THÔNG TIN ĐƠN HÀNG HOẶC KHIẾU NẠI HIỂN THỊ GIỮA KHUNG CHAT */}
              {activeConvMeta?.booking && (
                <div className="mx-auto max-w-md w-full bg-white border border-blue-200 rounded-2xl p-4 shadow-xs text-xs space-y-2 mb-3">
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
                    <div className="flex items-center gap-1.5 font-bold text-blue-700">
                      <CalendarCheck className="w-4 h-4" />
                      <span>Đơn hàng #{activeConvMeta.booking.bookingCode}</span>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 text-[10px] font-bold">
                      {activeConvMeta.booking.status}
                    </span>
                  </div>
                  <div className="font-bold text-slate-900">
                    {activeConvMeta.booking.serviceTitle}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] text-slate-600">
                    <div>
                      Lịch hẹn:{" "}
                      <strong className="text-slate-800">
                        {formatDateTimeVN(activeConvMeta.booking.scheduledDate)}
                      </strong>
                    </div>
                    <div>
                      Tổng tiền:{" "}
                      <strong className="text-emerald-700">
                        {activeConvMeta.booking.totalPrice.toLocaleString("vi-VN")}đ
                      </strong>
                    </div>
                    <div>
                      Đơn vị: <strong>{activeConvMeta.booking.shopName}</strong>
                    </div>
                    <div>
                      Nhân viên:{" "}
                      <strong>{activeConvMeta.booking.cleanerName || "Chưa gán"}</strong>
                    </div>
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Địa chỉ: <span className="text-slate-700">{activeConvMeta.booking.address}</span>
                  </div>
                  {activeConvMeta.booking.note && (
                    <div className="text-[11px] text-slate-500 italic bg-slate-50 p-2 rounded-lg">
                      Ghi chú: {activeConvMeta.booking.note}
                    </div>
                  )}
                </div>
              )}

              {activeConvMeta?.report && (() => {
                const parsed = parseReportReason(activeConvMeta.report.reason);
                return (
                  <div className="mx-auto max-w-md w-full bg-white border border-rose-200 rounded-2xl p-4 shadow-xs text-xs space-y-2 mb-3">
                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
                      <div className="flex items-center gap-1.5 font-bold text-rose-700">
                        <AlertTriangle className="w-4 h-4" />
                        <span>Đơn khiếu nại #{activeConvMeta.report.id}</span>
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 text-[10px] font-bold">
                        {activeConvMeta.report.status}
                      </span>
                    </div>
                    <div className="font-bold text-slate-900">
                      {parsed.title}
                    </div>
                    <div className="text-[11px] text-slate-600">
                      Người gửi: <strong className="text-slate-800">{activeConvMeta.report.reporterName}</strong>
                      {parsed.bookingCode && (
                        <> • Đơn: <strong className="font-mono text-blue-700">#{parsed.bookingCode}</strong></>
                      )}
                      {parsed.targetName && (
                        <> • Đối tượng: <strong className="text-slate-800">{parsed.targetName}</strong></>
                      )}
                      {" "}• {formatDateTimeVN(activeConvMeta.report.createdAt)}
                    </div>
                    {parsed.details && (
                      <div className="text-xs text-slate-800 bg-rose-50/50 p-2.5 rounded-xl border border-rose-100 whitespace-pre-wrap">
                        {parsed.details}
                      </div>
                    )}
                    {parsed.images && parsed.images.length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {parsed.images.map((imgUrl, idx) => (
                          <a
                            key={idx}
                            href={imgUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="block w-14 h-14 rounded-lg overflow-hidden border border-slate-200"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={imgUrl}
                              alt={`Minh chứng ${idx + 1}`}
                              className="w-full h-full object-cover"
                            />
                          </a>
                        ))}
                      </div>
                    )}
                    {activeConvMeta.report.adminNote && (
                      <div className="text-[11px] text-slate-600">
                        Ghi chú Admin: <strong>{activeConvMeta.report.adminNote}</strong>
                      </div>
                    )}
                  </div>
                );
              })()}

              {loadingMessages ? (
                <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-400">
                  <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                  <span>Đang tải tin nhắn...</span>
                </div>
              ) : messages.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-400">
                  Chưa có tin nhắn nào. Hãy gửi lời chào để bắt đầu!
                </div>
              ) : (
                messages.map((msg) => {
                  const isMine = currentUserId !== null && msg.senderId === currentUserId;
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${
                        isMine ? "items-end" : "items-start"
                      }`}
                    >
                      <div
                        className={`max-w-[78%] rounded-2xl px-4 py-2.5 text-xs shadow-2xs ${
                          isMine
                            ? "bg-blue-600 text-white rounded-br-sm"
                            : "bg-white text-slate-800 border border-slate-200 rounded-bl-sm"
                        }`}
                      >
                        {!isMine && (
                          <div className="text-[10px] font-bold text-blue-600 mb-0.5 flex items-center gap-1">
                            <UserCheck className="w-3 h-3" />
                            <span>{msg.senderName}</span>
                          </div>
                        )}
                        <p className="whitespace-pre-wrap leading-relaxed">
                          {msg.content}
                        </p>
                      </div>
                      <span className="text-[10px] text-slate-400 mt-1 px-1">
                        {formatDateTimeVN(msg.createdAt)}
                      </span>
                    </div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* FORM GỬI TIN NHẮN */}
            <form
              onSubmit={handleSend}
              className="p-3.5 border-t border-slate-200 bg-white flex items-center gap-2.5 shrink-0"
            >
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Nhập nội dung tin nhắn..."
                className="flex-1 px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 outline-none focus:border-blue-600"
              />
              <button
                type="submit"
                disabled={sending || !draft.trim()}
                className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-400 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer disabled:cursor-not-allowed shrink-0"
              >
                {sending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                <span>Gửi</span>
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
