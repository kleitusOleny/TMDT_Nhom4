"use client";

import React, { useRef, useState } from "react";
import { Calendar } from "lucide-react";

interface DateInputVNProps {
  value: string; // Định dạng ISO YYYY-MM-DD hoặc ""
  onChange: (isoDate: string) => void;
  min?: string;
  max?: string;
  placeholder?: string;
  className?: string;
  required?: boolean;
  disabled?: boolean;
  hideIcon?: boolean;
}

function isoToDisplay(iso: string): string {
  if (!iso) return "";
  const match = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return iso;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

function parseDisplayToIso(display: string): string | null {
  const match = display.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 1900 || year > 2100) {
    return null;
  }
  const d = new Date(year, month - 1, day);
  if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day) {
    return null;
  }
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export default function DateInputVN({
  value,
  onChange,
  min,
  max,
  placeholder = "dd/mm/yyyy",
  className = "",
  required = false,
  disabled = false,
  hideIcon = false,
}: DateInputVNProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const nativePickerRef = useRef<HTMLInputElement>(null);

  const displayValue = draft !== null ? draft : isoToDisplay(value);

  const handleTextChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    // Chỉ giữ số và dấu /
    const digits = raw.replace(/\D/g, "").slice(0, 8);
    let formatted = digits;
    if (digits.length > 4) {
      formatted = `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
    } else if (digits.length > 2) {
      formatted = `${digits.slice(0, 2)}/${digits.slice(2)}`;
    }

    if (formatted === "") {
      setDraft(null);
      onChange("");
      return;
    }

    setDraft(formatted);
    if (formatted.length === 10) {
      const iso = parseDisplayToIso(formatted);
      if (iso) {
        setDraft(null);
        onChange(iso);
      }
    }
  };

  const handleBlur = () => {
    if (draft !== null) {
      const iso = parseDisplayToIso(draft);
      if (iso) {
        onChange(iso);
      }
      setDraft(null);
    }
  };

  const openNativePicker = () => {
    if (disabled) return;
    const picker = nativePickerRef.current;
    if (!picker) return;
    try {
      if (typeof picker.showPicker === "function") {
        picker.showPicker();
      } else {
        picker.click();
      }
    } catch {
      picker.click();
    }
  };

  return (
    <div className="relative flex items-center w-full">
      <input
        type="text"
        inputMode="numeric"
        value={displayValue}
        onChange={handleTextChange}
        onBlur={handleBlur}
        placeholder={placeholder}
        required={required}
        disabled={disabled}
        maxLength={10}
        className={`${className} ${hideIcon ? "" : "pr-8"}`}
      />
      {!hideIcon && (
        <button
          type="button"
          onClick={openNativePicker}
          disabled={disabled}
          tabIndex={-1}
          title="Chọn ngày từ lịch"
          className="absolute right-2.5 text-slate-400 hover:text-blue-600 transition cursor-pointer disabled:opacity-40"
        >
          <Calendar className="w-4 h-4" />
        </button>
      )}
      <input
        ref={nativePickerRef}
        type="date"
        value={value}
        min={min}
        max={max}
        onChange={(e) => {
          setDraft(null);
          onChange(e.target.value);
        }}
        tabIndex={-1}
        aria-hidden="true"
        className="sr-only"
      />
    </div>
  );
}
