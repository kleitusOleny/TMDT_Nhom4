"use client";

import React, { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import Header from "@/src/components/Header";
import ChatCenter from "@/src/components/ChatCenter";
import { ArrowLeft, MessageSquare } from "lucide-react";

function ChatPageContent() {
  const searchParams = useSearchParams();
  const cParam = searchParams.get("c");
  const initialConversationId = cParam ? Number(cParam) || null : null;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <Header />
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-24 pb-10 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
              <MessageSquare className="w-5 h-5 text-blue-600" />
              <span>Trung tâm Tin nhắn</span>
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Trao đổi trực tiếp theo đơn hàng, đơn khiếu nại và nội bộ công ty
            </p>
          </div>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-slate-200 hover:bg-slate-100 rounded-xl text-xs font-semibold text-slate-700 transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Trang chủ</span>
          </Link>
        </div>

        <ChatCenter initialConversationId={initialConversationId} />
      </main>
    </div>
  );
}

export default function ChatPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center text-xs text-slate-400">
          Đang tải trang tin nhắn...
        </div>
      }
    >
      <ChatPageContent />
    </Suspense>
  );
}
