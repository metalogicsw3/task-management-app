/**
 * Core attendance rules, salary calculations, and timezone helpers.
 * All times are stored in UTC; display/comparison happens in Asia/Karachi.
 */

import { DeductionType } from '@/models/AttendanceRecord';
import { IOfficeSettings } from '@/models/OfficeSettings';

export const PAKISTAN_TZ = 'Asia/Karachi';

// ---------------------------------------------------------------------------
// Timezone helpers
// ---------------------------------------------------------------------------

/**
 * Returns the current date/time as a Date object whose UTC fields represent
 * the wall-clock time in Pakistan (PKT = UTC+5).
 * Use this only for "what time is it in Karachi right now" logic.
 */
export function nowInPakistan(): Date {
  return new Date(
    new Date().toLocaleString('en-US', { timeZone: PAKISTAN_TZ })
  );
}

/**
 * Given a UTC Date, return a new Date whose getHours()/getMinutes() etc.
 * reflect Pakistan local time (without altering the underlying instant).
 * This works by extracting the locale string and re-parsing it.
 */
export function toLocalPKT(utcDate: Date): Date {
  return new Date(
    utcDate.toLocaleString('en-US', { timeZone: PAKISTAN_TZ })
  );
}

/**
 * Returns "YYYY-MM-DD" for a UTC Date interpreted in Pakistan timezone.
 */
export function localDateString(utcDate: Date): string {
  const pkt = toLocalPKT(utcDate);
  const y = pkt.getFullYear();
  const m = String(pkt.getMonth() + 1).padStart(2, '0');
  const d = String(pkt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Returns a Date representing midnight UTC for the given "YYYY-MM-DD" local
 * date string when interpreted in Pakistan timezone.
 * We store this as the canonical `date` field on AttendanceRecord.
 */
export function localDateToUtcMidnight(dateStr: string): Date {
  // dateStr is "YYYY-MM-DD" in PKT; midnight PKT = midnight PKT-UTC offset
  // PKT is UTC+5, so midnight PKT = 19:00 UTC previous day
  // The easiest cross-env way: construct a Date string with the PKT offset
  return new Date(`${dateStr}T00:00:00+05:00`);
}

/**
 * Today's date string in PKT.
 */
export function todayPKT(): string {
  return localDateString(new Date());
}

// ---------------------------------------------------------------------------
// Time-of-day helpers
// ---------------------------------------------------------------------------

/** Parse "HH:MM" → { hours, minutes } */
function parseTime(hhmm: string): { hours: number; minutes: number } {
  const [h, m] = hhmm.split(':').map(Number);
  return { hours: h, minutes: m };
}

/** Total minutes since midnight for a "HH:MM" string */
export function timeToMinutes(hhmm: string): number {
  const { hours, minutes } = parseTime(hhmm);
  return hours * 60 + minutes;
}

/** Total minutes since midnight for a Date (in PKT) */
export function dateToMinutesPKT(d: Date): number {
  const local = toLocalPKT(d);
  return local.getHours() * 60 + local.getMinutes();
}

// ---------------------------------------------------------------------------
// Attendance status classification
// ---------------------------------------------------------------------------

export interface LateClassification {
  isOnTime: boolean;
  isGrace: boolean;
  isLate: boolean;
  /**
   * What deduction applies *after* allowance is consumed.
   */
  rawDeductionType: DeductionType;
}

/**
 * Classify a check-in time against office rules.
 * Does NOT account for the monthly late-allowance counter — that's done by
 * resolveDeduction().
 */
export function classifyCheckIn(
  checkInUtc: Date,
  settings: Pick<IOfficeSettings, 'officeStartTime' | 'gracePeriodMinutes'>
): LateClassification {
  const startMin = timeToMinutes(settings.officeStartTime); // e.g. 660 for 11:00
  const graceEnd = startMin + settings.gracePeriodMinutes; // e.g. 675 for 11:15
  const checkInMin = dateToMinutesPKT(checkInUtc);

  const noon = 12 * 60; // 720
  const halfOneThirty = 13 * 60 + 30; // 810

  if (checkInMin <= startMin) {
    return { isOnTime: true, isGrace: false, isLate: false, rawDeductionType: 'none' };
  }

  if (checkInMin <= graceEnd) {
    return { isOnTime: false, isGrace: true, isLate: false, rawDeductionType: 'none' };
  }

  // Late — determine severity
  let rawDeductionType: DeductionType;
  if (checkInMin < noon) {
    rawDeductionType = 'hourly'; // before 12:00 → 1-hour deduction
  } else if (checkInMin <= halfOneThirty) {
    rawDeductionType = 'half_day'; // 12:00–13:30 → half day
  } else {
    rawDeductionType = 'full_day'; // after 13:30 → full day
  }

  return { isOnTime: false, isGrace: false, isLate: true, rawDeductionType };
}

// ---------------------------------------------------------------------------
// Monthly late-allowance resolution
// ---------------------------------------------------------------------------

export interface DeductionResolution {
  deductionType: DeductionType;
  /**
   * Whether the remaining monthly leave absorbed this deduction.
   */
  leaveAbsorbed: boolean;
}

/**
 * Given how many lates already occurred this month (before this one) and the
 * raw deduction type, determine the actual deduction after applying the
 * monthly allowance.
 *
 * @param priorLateCount  Number of late occurrences BEFORE this check-in (0-based).
 * @param rawDeductionType  Severity of this late arrival.
 * @param settings  Office settings.
 * @param remainingLeaveAllowance  How many leave days still available this month.
 */
export function resolveDeduction(
  priorLateCount: number,
  rawDeductionType: DeductionType,
  settings: Pick<
    IOfficeSettings,
    'lateAllowancePerMonth' | 'lateAllowanceScope' | 'allowFullDayLeaveAbsorption'
  >,
  remainingLeaveAllowance: number,
  checkInMin: number // minutes since midnight PKT
): DeductionResolution {
  // Determine whether this late counts toward the free allowance
  const earlyLateThreshold = timeToMinutes('11:30'); // end of "early late" window

  let countsForAllowance: boolean;
  if (settings.lateAllowanceScope === 'early_lates_only') {
    // Only 11:16–11:30 consumes the free-late allowance
    countsForAllowance = checkInMin <= earlyLateThreshold;
  } else {
    // 'all_lates': every late uses the allowance
    countsForAllowance = true;
  }

  if (countsForAllowance && priorLateCount < settings.lateAllowancePerMonth) {
    // Still within allowance — no deduction
    return { deductionType: 'none', leaveAbsorbed: false };
  }

  // Allowance exhausted (or not applicable) — apply deduction
  // Can remaining monthly leave absorb it?
  if (remainingLeaveAllowance > 0) {
    const eligible =
      rawDeductionType === 'half_day' ||
      (rawDeductionType === 'full_day' && settings.allowFullDayLeaveAbsorption);

    if (eligible) {
      return { deductionType: 'none', leaveAbsorbed: true };
    }
  }

  return { deductionType: rawDeductionType, leaveAbsorbed: false };
}

// ---------------------------------------------------------------------------
// Salary calculations
// ---------------------------------------------------------------------------

export interface SalaryRates {
  monthlySalary: number;
  dailyRate: number;
  hourlyRate: number;
  halfDayRate: number;
}

export function computeSalaryRates(monthlySalary: number): SalaryRates {
  return {
    monthlySalary,
    dailyRate: monthlySalary / 22,
    hourlyRate: monthlySalary / 176,
    halfDayRate: monthlySalary / 44,
  };
}

export function computeDeductionAmount(
  deductionType: DeductionType,
  rates: SalaryRates
): number {
  switch (deductionType) {
    case 'hourly':
      return rates.hourlyRate;
    case 'half_day':
      return rates.halfDayRate;
    case 'full_day':
      return rates.dailyRate;
    default:
      return 0;
  }
}

// ---------------------------------------------------------------------------
// IP validation
// ---------------------------------------------------------------------------

/**
 * Extract the real client IP from a Next.js request, trusting only
 * the headers that a known reverse proxy sets.
 *
 * Next.js on Vercel/NGINX sets `x-forwarded-for` from the CDN edge.
 * We take only the FIRST IP in the chain (the original client).
 * We do NOT trust client-supplied headers blindly — the caller must
 * decide whether to use x-forwarded-for based on their infrastructure.
 *
 * Returns null when the IP cannot be determined reliably.
 */
export function extractClientIp(request: Request | { headers: { get(name: string): string | null } }): string | null {
  // Vercel and many proxies set x-real-ip to the actual client IP
  const realIp = request.headers.get('x-real-ip');
  if (realIp && isValidIp(realIp.trim())) {
    return realIp.trim();
  }

  // x-forwarded-for: client, proxy1, proxy2 — take leftmost (original client)
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0].trim();
    if (isValidIp(first)) return first;
  }

  // CF-Connecting-IP (Cloudflare)
  const cfIp = request.headers.get('cf-connecting-ip');
  if (cfIp && isValidIp(cfIp.trim())) {
    return cfIp.trim();
  }

  return null;
}

function isValidIp(ip: string): boolean {
  // Basic IPv4 and IPv6 format validation
  const ipv4 = /^(\d{1,3}\.){3}\d{1,3}$/;
  const ipv6 = /^[0-9a-f:]+$/i;
  return ipv4.test(ip) || ipv6.test(ip);
}

/**
 * True when `ip` is one of the manually approved office IPs, or the IP last
 * reported by the trusted office computer (see /api/office-settings/office-device).
 */
export function isApprovedIp(
  ip: string | null,
  settings: Pick<IOfficeSettings, 'approvedIPs' | 'officeDeviceIp'>
): boolean {
  if (!ip) return false;
  return (settings.approvedIPs || []).includes(ip) || settings.officeDeviceIp === ip;
}

/**
 * Whether the office computer may update the office IP right now: working days,
 * from 2h before office start to 2h after office end (PKT). Outside these hours
 * a laptop taken home must not turn the home connection into the "office" IP.
 */
export function isWithinOfficeDeviceWindow(
  settings: Pick<IOfficeSettings, 'workingDays' | 'officeStartTime' | 'officeEndTime'>,
  now: Date = new Date()
): boolean {
  const pkt = toLocalPKT(now);
  if (!(settings.workingDays || []).includes(pkt.getDay())) return false;
  const minutes = pkt.getHours() * 60 + pkt.getMinutes();
  return (
    minutes >= timeToMinutes(settings.officeStartTime) - 120 &&
    minutes <= timeToMinutes(settings.officeEndTime) + 120
  );
}

// ---------------------------------------------------------------------------
// Working day helpers
// ---------------------------------------------------------------------------

/**
 * Returns true when a given date (in PKT) falls on a configured working day.
 */
export function isWorkingDay(date: Date, workingDays: number[]): boolean {
  const local = toLocalPKT(date);
  return workingDays.includes(local.getDay());
}

/**
 * Count working days (Mon–Fri by default) between two dates inclusive.
 */
export function countWorkingDays(
  start: Date,
  end: Date,
  workingDays: number[]
): number {
  let count = 0;
  const cursor = new Date(start);
  cursor.setHours(0, 0, 0, 0);
  const endMs = new Date(end).setHours(23, 59, 59, 999);
  while (cursor.getTime() <= endMs) {
    if (workingDays.includes(cursor.getDay())) count++;
    cursor.setDate(cursor.getDate() + 1);
  }
  return count;
}
