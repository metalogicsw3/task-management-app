import { computeSalaryRates } from '@/lib/attendance';
import { verifyAuth } from '@/lib/auth';
import dbConnect from '@/lib/mongodb';
import AttendanceRecord from '@/models/AttendanceRecord';
import EmployeeProfile from '@/models/EmployeeProfile';
import LeaveRequest from '@/models/LeaveRequest';
import OfficeSettings from '@/models/OfficeSettings';
import mongoose from 'mongoose';
import { NextRequest, NextResponse } from 'next/server';

/**
 * GET /api/payroll/live?year=YYYY&month=M&userId=...
 *
 * Real-time salary calculation straight from attendance + leave records.
 * No payroll document needed — always reflects the latest state.
 *
 * Rules applied:
 *  - Every approved leave within the monthly allowance → free (paid leave).
 *  - Every approved leave day beyond the allowance → full-day deduction.
 *  - Late arrivals: first N per month are free (allowance).
 *  - Late arrivals beyond the allowance → hourly / half-day / full-day deduction
 *    based on check-in time (already stored on the AttendanceRecord).
 *  - Unauthorized absences → full-day deduction each.
 */
export async function GET(request: NextRequest) {
  const user = await verifyAuth(request);
  if (!user) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });

  await dbConnect();

  const { searchParams } = new URL(request.url);
  const now = new Date();
  const year  = parseInt(searchParams.get('year')  || String(now.getFullYear()));
  const month = parseInt(searchParams.get('month') || String(now.getMonth() + 1));
  const requestedUserId = searchParams.get('userId');

  // Auth: employees can only see their own
  let targetUserId: string;
  if (user.role === 'admin') {
    targetUserId = requestedUserId || user.userId;
  } else {
    if (requestedUserId && requestedUserId !== user.userId) {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
    }
    targetUserId = user.userId;
  }

  const targetObjectId = new mongoose.Types.ObjectId(targetUserId);

  // Employee profile
  const profile = await EmployeeProfile.findOne({ userId: targetObjectId })
    .populate('userId', 'username email');
  if (!profile) {
    return NextResponse.json({ success: false, error: 'No employee profile found.' }, { status: 404 });
  }

  const settings = await OfficeSettings.findOne() || await OfficeSettings.create({});

  // Month boundaries (calendar month in server timezone — good enough for
  // the month filter; individual record dates are stored as PKT midnight UTC)
  const monthStart = new Date(year, month - 1, 1);
  const monthEnd   = new Date(year, month,     0, 23, 59, 59);

  // ── 1. Attendance records ────────────────────────────────────────────────
  const attendance = await AttendanceRecord.find({
    userId: targetObjectId,
    date:   { $gte: monthStart, $lte: monthEnd },
  }).sort({ date: 1 });

  const rates = computeSalaryRates(profile.monthlySalary);

  let daysPresent          = 0;
  let daysAbsent           = 0;
  let attendanceLeaves     = 0; // on_leave records already in attendance
  let lateArrivals         = 0;
  let totalMinutesWorked   = 0;
  let earlyDepartures      = 0;
  let unauthorizedAbsences = 0;
  let hourlyDeductions     = 0;
  let halfDayDeductions    = 0;
  let fullDayDeductions    = 0;
  let unauthDeductions     = 0;
  let leaveAbsorbedCount   = 0; // how many late penalties were absorbed by leave

  const lateRows: Array<{
    date: string;
    checkInTime: string | null;
    deductionType: string;
    deductionAmount: number;
    leaveAbsorbed: boolean;
  }> = [];

  for (const rec of attendance) {
    switch (rec.status) {
      case 'present':
      case 'late':
        daysPresent++;
        break;
      case 'absent':
        daysAbsent++;
        if (rec.isUnauthorizedAbsence) {
          unauthorizedAbsences++;
          unauthDeductions += rates.dailyRate;
        }
        break;
      case 'on_leave':
        attendanceLeaves++;
        break;
    }

    if (rec.isLate) {
      lateArrivals++;
      lateRows.push({
        date:            rec.date,
        checkInTime:     rec.checkInTime,
        deductionType:   rec.deductionType,
        deductionAmount: rec.deductionAmount,
        leaveAbsorbed:   rec.leaveAbsorbed,
      });
    }

    if (rec.leaveAbsorbed)      leaveAbsorbedCount++;
    if (rec.totalMinutesWorked) totalMinutesWorked += rec.totalMinutesWorked;
    if (rec.isEarlyDeparture)   earlyDepartures++;

    // Deductions already recorded on the attendance record (set at check-in)
    if (rec.deductionType === 'hourly')   hourlyDeductions   += rates.hourlyRate;
    if (rec.deductionType === 'half_day') halfDayDeductions  += rates.halfDayRate;
    if (rec.deductionType === 'full_day') fullDayDeductions  += rates.dailyRate;
  }

  // ── 2. Leave requests ────────────────────────────────────────────────────
  // Fetch ALL approved leaves for this month — monthly-allowance and others.
  const allApprovedLeaves = await LeaveRequest.find({
    userId:    targetObjectId,
    status:    'approved',
    startDate: { $gte: monthStart, $lte: monthEnd },
  });

  // Total working days consumed by approved leaves
  const totalLeaveDaysTaken = allApprovedLeaves.reduce(
    (sum, l) => sum + (l.workingDaysCovered || 1), 0
  );

  // How many of those were paid (within the monthly allowance)
  const paidLeaveAllowance  = settings.monthlyPaidLeaveAllowance; // e.g. 1
  const paidLeaveDays       = Math.min(totalLeaveDaysTaken, paidLeaveAllowance);
  const extraLeaveDays      = Math.max(0, totalLeaveDaysTaken - paidLeaveAllowance);

  // Extra leave days (beyond allowance) each cost a full-day salary
  const extraLeaveDeductions = extraLeaveDays * rates.dailyRate;

  // Remaining paid-leave allowance
  const leaveAllowanceRemaining = Math.max(0, paidLeaveAllowance - paidLeaveDays);

  // ── 3. Total deductions & estimated salary ───────────────────────────────
  const lateDeductions = hourlyDeductions + halfDayDeductions + fullDayDeductions;

  const totalDeductions =
    lateDeductions +
    unauthDeductions +
    extraLeaveDeductions;

  const estimatedSalary = Math.max(0, profile.monthlySalary - totalDeductions);

  // ── 4. Response ──────────────────────────────────────────────────────────
  const today          = new Date();
  const isCurrentMonth = today.getFullYear() === year && today.getMonth() + 1 === month;
  const daysInMonth    = new Date(year, month, 0).getDate();
  const daysElapsed    = isCurrentMonth ? today.getDate() : daysInMonth;

  return NextResponse.json({
    success: true,
    live: true,
    year,
    month,
    isCurrentMonth,
    daysElapsed,
    daysInMonth,
    employee: {
      id:         profile._id,
      userId:     targetUserId,
      username:   typeof profile.userId === 'object'
        ? (profile.userId as { username: string }).username
        : '',
      employeeId: profile.employeeId,
    },
    salary: {
      baseMonthlySalary: profile.monthlySalary,
      dailyRate:         rates.dailyRate,
      hourlyRate:        rates.hourlyRate,
      halfDayRate:       rates.halfDayRate,
    },
    attendance: {
      totalWorkingDays:  settings.monthlyWorkingDays,
      daysPresent,
      daysAbsent,
      approvedLeaves:    attendanceLeaves,
      lateArrivals,
      totalHoursWorked:  Math.round((totalMinutesWorked / 60) * 100) / 100,
      earlyDepartures,
      unauthorizedAbsences,
      leaveAbsorbedCount,
      lateRows,
    },
    leaves: {
      totalLeaveDaysTaken,
      paidLeaveDays,
      extraLeaveDays,
      leaveAllowanceTotal:     paidLeaveAllowance,
      leaveAllowanceRemaining,
    },
    deductions: {
      // Late arrival deductions
      hourlyDeductions,
      halfDayDeductions,
      fullDayDeductions,
      lateDeductions,
      // Absence deductions
      unauthorizedAbsenceDeductions: unauthDeductions,
      // Extra leave deductions (beyond the paid allowance)
      extraLeaveDeductions,
      // Grand total
      totalDeductions,
    },
    estimatedSalary,
  });
}
