import { NextRequest, NextResponse } from "next/server";
import { analyzeReviewSentiment } from "@/src/lib/sentiment";
import prisma from "@/src/lib/prisma";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { text, reviewId, threshold = 0.45 } = body;

    if (!text || typeof text !== "string" || !text.trim()) {
      return NextResponse.json(
        { success: false, message: "Thiếu nội dung bình luận" },
        { status: 400 }
      );
    }

    const predictions = await analyzeReviewSentiment(text, threshold);

    // Nếu có truyền reviewId, tự động cập nhật ngay kết quả phân loại vào Database
    if (reviewId) {
      const parsedReviewId = parseInt(reviewId, 10);
      if (!isNaN(parsedReviewId)) {
        await prisma.review.update({
          where: { id: parsedReviewId },
          data: {
            aspectSentiments: JSON.parse(JSON.stringify(predictions)),
          },
        });
      }
    }

    return NextResponse.json({
      success: true,
      predictions,
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Lỗi phân tích cảm xúc";
    return NextResponse.json({ success: false, message: msg }, { status: 500 });
  }
}
