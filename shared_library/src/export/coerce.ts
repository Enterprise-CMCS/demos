import type { DateParts, DateTimeParts, ExcelCoercedCell, ExportDataType } from "./types.js";

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const US_DATE_RE = /^(\d{2})\/(\d{2})\/(\d{4})$/;
const ISO_DATETIME_RE =
  /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?$/i;
const INTEGER_RE = /^-?\d+$/;

const DEFAULT_DATE_NUM_FMT = "mm/dd/yyyy";
const DEFAULT_DATETIME_NUM_FMT = "yyyy-mm-dd hh:mm:ss";
const DEFAULT_INTEGER_NUM_FMT = "0";
const TEXT_NUM_FMT = "@";

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export function parseDateParts(raw: unknown): DateParts | null {
  if (raw instanceof Date) {
    if (Number.isNaN(raw.getTime())) {
      return null;
    }
    return {
      year: raw.getUTCFullYear(),
      month: raw.getUTCMonth() + 1,
      day: raw.getUTCDate(),
    };
  }

  if (typeof raw !== "string") {
    return null;
  }

  const trimmed = raw.trim();
  if (trimmed === "") {
    return null;
  }

  const isoMatch = ISO_DATE_RE.exec(trimmed);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    return isValidCalendarDate(year, month, day) ? { year, month, day } : null;
  }

  const usMatch = US_DATE_RE.exec(trimmed);
  if (usMatch) {
    const month = Number(usMatch[1]);
    const day = Number(usMatch[2]);
    const year = Number(usMatch[3]);
    return isValidCalendarDate(year, month, day) ? { year, month, day } : null;
  }

  const isoDateTimeMatch = ISO_DATETIME_RE.exec(trimmed);
  if (isoDateTimeMatch) {
    const year = Number(isoDateTimeMatch[1]);
    const month = Number(isoDateTimeMatch[2]);
    const day = Number(isoDateTimeMatch[3]);
    if (!isValidCalendarDate(year, month, day)) {
      return null;
    }
    const parsed = new Date(trimmed);
    if (Number.isNaN(parsed.getTime())) {
      return null;
    }
    return {
      year: parsed.getUTCFullYear(),
      month: parsed.getUTCMonth() + 1,
      day: parsed.getUTCDate(),
    };
  }

  return null;
}

export function parseDateTimeParts(raw: unknown): DateTimeParts | null {
  if (raw instanceof Date) {
    if (Number.isNaN(raw.getTime())) {
      return null;
    }
    return {
      year: raw.getUTCFullYear(),
      month: raw.getUTCMonth() + 1,
      day: raw.getUTCDate(),
      hours: raw.getUTCHours(),
      minutes: raw.getUTCMinutes(),
      seconds: raw.getUTCSeconds(),
      iso: raw.toISOString(),
    };
  }

  if (typeof raw !== "string") {
    return null;
  }

  const trimmed = raw.trim();
  if (trimmed === "") {
    return null;
  }

  const match = ISO_DATETIME_RE.exec(trimmed);
  if (!match) {
    return null;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!isValidCalendarDate(year, month, day)) {
    return null;
  }

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }

  return {
    year: parsed.getUTCFullYear(),
    month: parsed.getUTCMonth() + 1,
    day: parsed.getUTCDate(),
    hours: parsed.getUTCHours(),
    minutes: parsed.getUTCMinutes(),
    seconds: parsed.getUTCSeconds(),
    iso: parsed.toISOString(),
  };
}

function parseSafeInteger(raw: unknown): number | null {
  if (typeof raw === "number") {
    return Number.isSafeInteger(raw) ? raw : null;
  }
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (INTEGER_RE.test(trimmed)) {
      const parsed = Number(trimmed);
      if (Number.isSafeInteger(parsed)) {
        return parsed;
      }
    }
  }
  return null;
}

function parseFiniteNumber(raw: unknown): number | null {
  if (typeof raw === "number") {
    return Number.isFinite(raw) ? raw : null;
  }
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (trimmed !== "") {
      const parsed = Number(trimmed);
      if (Number.isFinite(parsed)) {
        return parsed;
      }
    }
  }
  return null;
}

function parseBoolean(raw: unknown): boolean | null {
  if (typeof raw === "boolean") {
    return raw;
  }
  if (typeof raw === "string") {
    const lower = raw.trim().toLowerCase();
    if (lower === "true") {
      return true;
    }
    if (lower === "false") {
      return false;
    }
  }
  return null;
}

function fallbackText(raw: unknown): ExcelCoercedCell {
  return { kind: "value", value: String(raw), numFmt: TEXT_NUM_FMT };
}

export function coerceForExcel(
  raw: unknown,
  dataType: ExportDataType = "text",
  numFmtOverride?: string
): ExcelCoercedCell {
  if (raw === null || raw === undefined || raw === "") {
    return { kind: "empty" };
  }

  if (dataType === "text") {
    return { kind: "value", value: String(raw), numFmt: numFmtOverride ?? TEXT_NUM_FMT };
  }

  if (raw === "-") {
    return fallbackText(raw);
  }

  switch (dataType) {
    case "integer": {
      const n = parseSafeInteger(raw);
      return n !== null
        ? { kind: "value", value: n, numFmt: numFmtOverride ?? DEFAULT_INTEGER_NUM_FMT }
        : fallbackText(raw);
    }
    case "number": {
      const n = parseFiniteNumber(raw);
      if (n === null) {
        return fallbackText(raw);
      }
      return numFmtOverride !== undefined
        ? { kind: "value", value: n, numFmt: numFmtOverride }
        : { kind: "value", value: n };
    }
    case "boolean": {
      const b = parseBoolean(raw);
      if (b === null) {
        return fallbackText(raw);
      }
      return numFmtOverride !== undefined
        ? { kind: "value", value: b, numFmt: numFmtOverride }
        : { kind: "value", value: b };
    }
    case "date": {
      const parts = parseDateParts(raw);
      return parts !== null
        ? { kind: "date", parts, numFmt: numFmtOverride ?? DEFAULT_DATE_NUM_FMT }
        : fallbackText(raw);
    }
    case "datetime": {
      const parts = parseDateTimeParts(raw);
      return parts !== null
        ? {
            kind: "datetime",
            parts: {
              year: parts.year,
              month: parts.month,
              day: parts.day,
              hours: parts.hours,
              minutes: parts.minutes,
              seconds: parts.seconds,
            },
            numFmt: numFmtOverride ?? DEFAULT_DATETIME_NUM_FMT,
          }
        : fallbackText(raw);
    }
  }
}

export function coerceForCsv(raw: unknown, dataType: ExportDataType = "text"): string {
  if (raw === null || raw === undefined || raw === "") {
    return "";
  }

  if (dataType === "text") {
    return String(raw);
  }

  if (raw === "-") {
    return "-";
  }

  switch (dataType) {
    case "date": {
      const parts = parseDateParts(raw);
      if (parts === null) {
        return String(raw);
      }
      const year = String(parts.year).padStart(4, "0");
      const month = String(parts.month).padStart(2, "0");
      const day = String(parts.day).padStart(2, "0");
      return `${year}-${month}-${day}`;
    }
    case "datetime": {
      const parts = parseDateTimeParts(raw);
      return parts !== null ? parts.iso : String(raw);
    }
    case "integer": {
      const n = parseSafeInteger(raw);
      return n !== null ? String(n) : String(raw);
    }
    case "number": {
      const n = parseFiniteNumber(raw);
      return n !== null ? String(n) : String(raw);
    }
    case "boolean": {
      const b = parseBoolean(raw);
      return b !== null ? String(b) : String(raw);
    }
  }
}
