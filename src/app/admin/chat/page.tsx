"use client";

import React, { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import ChatCenter from "@/src/components/ChatCenter";

function AdminChatContent() {
  const searchParams = useSearchParams();
  const cParam = searchParams.get("c");
  const initialConversationId = cParam ? Number(cParam) || null : null;

  return (
    <ChatCenter
      initialConversationId={initialConversationId}
      className="flex-1 min-h-0 h-[calc(100vh-64px)] rounded-none border-0 shadow-none"
    />
  );
}

export default function AdminChatPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center text-xs text-slate-400">
          Đang tải khung tin nhắn...
        </div>
      }
    >
      <AdminChatContent />
    </Suspense>
  );
}
