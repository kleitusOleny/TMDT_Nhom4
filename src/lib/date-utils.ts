/**
 * Tiện ích định dạng ngày tháng theo chuẩn Việt Nam dd/mm/yyyy cho toàn bộ dự án
 */

export function formatDateVN(dateInput: string | number | Date | null | undefined): string {
  if (!dateInput) return "";
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return "";

  const day = d.getDate().toString().padStart(2, "0");
  const month = (d.getMonth() + 1).toString().padStart(2, "0");
  const year = d.getFullYear();

  return `${day}/${month}/${year}`;
}

export function formatDateTimeVN(dateInput: string | number | Date | null | undefined): string {
  if (!dateInput) return "";
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return "";

  const hours = d.getHours().toString().padStart(2, "0");
  const minutes = d.getMinutes().toString().padStart(2, "0");
  const day = d.getDate().toString().padStart(2, "0");
  const month = (d.getMonth() + 1).toString().padStart(2, "0");
  const year = d.getFullYear();

  return `${hours}:${minutes} ${day}/${month}/${year}`;
}

export type DateRangePresetKey = "ALL" | "7D" | "30D" | "1M" | "3M" | "6M";

export const DATE_RANGE_PRESETS: {
  key: Exclude<DateRangePresetKey, "ALL">;
  label: string;
}[] = [
  { key: "7D", label: "7 ngày" },
  { key: "30D", label: "30 ngày" },
  { key: "1M", label: "1 tháng" },
  { key: "3M", label: "3 tháng" },
  { key: "6M", label: "6 tháng" },
];

function toIsoLocalDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function getDateRangePreset(key: DateRangePresetKey): {
  from: string;
  to: string;
} {
  if (key === "ALL") return { from: "", to: "" };
  const end = new Date();
  const start = new Date(end);
  if (key === "7D") start.setDate(start.getDate() - 6);
  else if (key === "30D") start.setDate(start.getDate() - 29);
  else if (key === "1M") start.setMonth(start.getMonth() - 1);
  else if (key === "3M") start.setMonth(start.getMonth() - 3);
  else if (key === "6M") start.setMonth(start.getMonth() - 6);
  return { from: toIsoLocalDate(start), to: toIsoLocalDate(end) };
}

export interface RevenueChartBucket {
  date: string;
  formattedDate: string;
  totalRevenue: number;
  platformFee: number;
  sellerRevenue: number;
  orderCount: number;
}

/**
 * Gom nhóm dữ liệu biểu đồ theo ngày (<28 ngày), tuần (28-149 ngày), hoặc tháng (>=150 ngày).
 */
export function buildRevenueChartBuckets<
  T extends { scheduledDate: Date | string; totalPrice: unknown; status?: string }
>(
  fromDate: Date,
  toDate: Date,
  bookings: T[],
  options?: { excludeCancelledRevenue?: boolean }
): RevenueChartBucket[] {
  const diffDays = Math.max(
    1,
    Math.round((toDate.getTime() - fromDate.getTime()) / 86400000) + 1
  );
  const granularity: "day" | "week" | "month" =
    diffDays >= 150 ? "month" : diffDays >= 28 ? "week" : "day";

  const bucketMap = new Map<string, RevenueChartBucket>();

  if (granularity === "day") {
    const cur = new Date(fromDate);
    while (cur <= toDate) {
      const key = cur.toISOString().split("T")[0];
      const parts = key.split("-");
      bucketMap.set(key, {
        date: key,
        formattedDate: `${parts[2]}/${parts[1]}`,
        totalRevenue: 0,
        platformFee: 0,
        sellerRevenue: 0,
        orderCount: 0,
      });
      cur.setUTCDate(cur.getUTCDate() + 1);
    }
  } else if (granularity === "week") {
    const cur = new Date(fromDate);
    let weekIdx = 0;
    while (cur <= toDate) {
      const weekStart = new Date(cur);
      const weekEnd = new Date(cur);
      weekEnd.setUTCDate(weekEnd.getUTCDate() + 6);
      if (weekEnd > toDate) weekEnd.setTime(toDate.getTime());

      const sStr = weekStart.toISOString().split("T")[0];
      const eStr = weekEnd.toISOString().split("T")[0];
      const sParts = sStr.split("-");
      const eParts = eStr.split("-");
      const key = `W${weekIdx}`;
      bucketMap.set(key, {
        date: `Tuần: ${sParts[2]}/${sParts[1]}/${sParts[0]} - ${eParts[2]}/${eParts[1]}/${eParts[0]}`,
        formattedDate: `${sParts[2]}/${sParts[1]}`,
        totalRevenue: 0,
        platformFee: 0,
        sellerRevenue: 0,
        orderCount: 0,
      });
      weekIdx += 1;
      cur.setUTCDate(cur.getUTCDate() + 7);
    }
  } else {
    const cur = new Date(Date.UTC(fromDate.getUTCFullYear(), fromDate.getUTCMonth(), 1));
    const endMonth = new Date(Date.UTC(toDate.getUTCFullYear(), toDate.getUTCMonth(), 1));
    while (cur <= endMonth) {
      const y = cur.getUTCFullYear();
      const m = String(cur.getUTCMonth() + 1).padStart(2, "0");
      const key = `${y}-${m}`;
      bucketMap.set(key, {
        date: `Tháng ${m}/${y}`,
        formattedDate: `${m}/${y}`,
        totalRevenue: 0,
        platformFee: 0,
        sellerRevenue: 0,
        orderCount: 0,
      });
      cur.setUTCMonth(cur.getUTCMonth() + 1);
    }
  }

  for (const b of bookings) {
    const d = new Date(b.scheduledDate);
    let key: string;
    if (granularity === "day") {
      key = d.toISOString().split("T")[0];
    } else if (granularity === "week") {
      const dayOffset = Math.floor((d.getTime() - fromDate.getTime()) / 86400000);
      const weekIdx = Math.max(0, Math.floor(dayOffset / 7));
      key = `W${weekIdx}`;
    } else {
      const y = d.getUTCFullYear();
      const m = String(d.getUTCMonth() + 1).padStart(2, "0");
      key = `${y}-${m}`;
    }

    const bucket = bucketMap.get(key);
    if (!bucket) continue;

    bucket.orderCount += 1;
    if (options?.excludeCancelledRevenue && b.status === "CANCELLED") {
      continue;
    }
    const amt = Number(b.totalPrice);
    const fee = Math.round(amt * 0.15);
    bucket.totalRevenue += amt;
    bucket.platformFee += fee;
    bucket.sellerRevenue += amt - fee;
  }

  return Array.from(bucketMap.values());
}
