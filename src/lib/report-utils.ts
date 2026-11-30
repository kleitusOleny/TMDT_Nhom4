export interface ParsedReportReason {
  title: string;
  details: string;
  bookingCode?: string;
  targetName?: string;
  images?: string[];
}

export function parseReportReason(raw: string): ParsedReportReason {
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object") {
      return {
        title: String(parsed.title || "Báo cáo vi phạm"),
        details: String(parsed.details || ""),
        bookingCode: parsed.bookingCode ? String(parsed.bookingCode) : undefined,
        targetName: parsed.targetName ? String(parsed.targetName) : undefined,
        images: Array.isArray(parsed.images) ? parsed.images : undefined,
      };
    }
  } catch {
    // Plain text fallback
  }
  return { title: raw, details: "" };
}
