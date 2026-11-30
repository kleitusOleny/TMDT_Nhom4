"use client";

import React, { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Header from "@/src/components/Header";
import ChatCenter from "@/src/components/ChatCenter";

function ChatPageContent() {
  const searchParams = useSearchParams();
  const cParam = searchParams.get("c");
  const initialConversationId = cParam ? Number(cParam) || null : null;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <Header />
      <main className="flex-1 w-full flex flex-col">
        <ChatCenter
          initialConversationId={initialConversationId}
          className="flex-1 min-h-[560px] h-[calc(100vh-80px)] rounded-none border-x-0 border-b-0 shadow-none"
        />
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
