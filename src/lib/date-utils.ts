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
