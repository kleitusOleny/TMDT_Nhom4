export interface AspectSentimentItem {
  aspect: string;
  sentiment: "POSITIVE" | "NEGATIVE" | "NEUTRAL";
  confidence: number;
  highlightText: string;
}

/**
 * Phân tích cảm xúc đa khía cạnh cho văn bản bình luận.
 * Ưu tiên gọi FastAPI PhoBERT (port 8000), nếu không sẵn sàng thì fallback rule-based thông minh.
 */
export async function analyzeReviewSentiment(
  text: string,
  threshold: number = 0.45
): Promise<AspectSentimentItem[]> {
  if (!text || typeof text !== "string" || !text.trim()) {
    return [];
  }

  // 1. Thử gọi FastAPI PhoBERT AI Microservice (cổng 8000)
  try {
    const aiRes = await fetch("http://127.0.0.1:8000/predict", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, threshold }),
      cache: "no-store",
    });

    if (aiRes.ok) {
      const data = await aiRes.json();
      if (Array.isArray(data.predictions) && data.predictions.length > 0) {
        return data.predictions;
      }
    }
  } catch {
    // AI Service chưa bật hoặc chưa sẵn sàng
  }

  // 2. Rule-based heuristic phân tích khía cạnh tiếng Việt
  const lower = text.toLowerCase();
  const results: AspectSentimentItem[] = [];

  // Khía cạnh Chất lượng
  if (
    lower.includes("sạch") ||
    lower.includes("kỹ") ||
    lower.includes("bẩn") ||
    lower.includes("bóng") ||
    lower.includes("hôi") ||
    lower.includes("ố") ||
    lower.includes("gọn") ||
    lower.includes("tốt")
  ) {
    const isNeg =
      lower.includes("không sạch") ||
      lower.includes("chưa sạch") ||
      lower.includes("bẩn") ||
      lower.includes("hôi") ||
      lower.includes("tệ") ||
      lower.includes("kém");
    results.push({
      aspect: "Chất lượng",
      sentiment: isNeg ? "NEGATIVE" : "POSITIVE",
      confidence: 0.88,
      highlightText: text,
    });
  }

  // Khía cạnh Nhân sự
  if (
    lower.includes("nhân viên") ||
    lower.includes("thợ") ||
    lower.includes("thái độ") ||
    lower.includes("nhiệt tình") ||
    lower.includes("lịch sự") ||
    lower.includes("tận tình") ||
    lower.includes("chăm chỉ")
  ) {
    const isNeg =
      lower.includes("khó chịu") ||
      lower.includes("cáu") ||
      lower.includes("thô lỗ") ||
      lower.includes("ẩu") ||
      lower.includes("lười");
    results.push({
      aspect: "Nhân sự",
      sentiment: isNeg ? "NEGATIVE" : "POSITIVE",
      confidence: 0.85,
      highlightText: text,
    });
  }

  // Khía cạnh Giá cả
  if (
    lower.includes("giá") ||
    lower.includes("đắt") ||
    lower.includes("rẻ") ||
    lower.includes("chi phí") ||
    lower.includes("tiền") ||
    lower.includes("ưu đãi")
  ) {
    const isNeg =
      lower.includes("đắt") ||
      lower.includes("cao") ||
      lower.includes("chát") ||
      lower.includes("không đáng");
    results.push({
      aspect: "Giá cả",
      sentiment: isNeg ? "NEGATIVE" : "POSITIVE",
      confidence: 0.82,
      highlightText: text,
    });
  }

  // Khía cạnh Thời gian
  if (
    lower.includes("giờ") ||
    lower.includes("trễ") ||
    lower.includes("muộn") ||
    lower.includes("nhanh") ||
    lower.includes("đúng hẹn") ||
    lower.includes("sớm")
  ) {
    const isNeg =
      lower.includes("trễ") ||
      lower.includes("muộn") ||
      lower.includes("chậm") ||
      lower.includes("hủy");
    results.push({
      aspect: "Thời gian",
      sentiment: isNeg ? "NEGATIVE" : "POSITIVE",
      confidence: 0.84,
      highlightText: text,
    });
  }

  if (results.length === 0) {
    results.push({
      aspect: "Chất lượng",
      sentiment: "POSITIVE",
      confidence: 0.75,
      highlightText: text,
    });
  }

  return results;
}
