import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import AttendanceRecord from '@/models/AttendanceRecord';
import EmployeeProfile from '@/models/EmployeeProfile';
import OfficeSettings from '@/models/OfficeSettings';
import LeaveRequest from '@/models/LeaveRequest';
import { verifyAuth } from '@/lib/auth';
import { computeSalaryRates } from '@/lib/attendance';
import mongoose from 'mongoose';

/**
 * GET /api/payroll/live?year=YYYY&month=M&userId=...
 *
 * Computes a real-time salary breakdown directly from attendance records.
 * No payroll document needed — always reflects the latest data.
 *
 * Employees can only query their own. Admins can query anyone.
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

  // Employee profile (salary)
  const targetObjectId = new mongoose.Types.ObjectId(targetUserId);
  const profile = await EmployeeProfile.findOne({ userId: targetObjectId }).populate('userId', 'username email');
  if (!profile) {
    return NextResponse.json({ success: false, error: 'No employee profile found.' }, { status: 404 });
  }

  const settings = await OfficeSettings.findOne() || await OfficeSettings.create({});

  // Month boundaries
  const monthStart = new Date(year, month - 1, 1);
  const monthEnd   = new Date(year, month,     0, 23, 59, 59);

  // Pull all attendance records for the month
  const attendance = await AttendanceRecord.find({
    userId: targetObjectId,
    date:   { $gte: monthStart, $lte: monthEnd },
  }).sort({ date: 1 });

  const rates = computeSalaryRates(profile.monthlySalary);

  // Aggregate
  let daysPresent            = 0;
  let daysAbsent             = 0;
  let approvedLeaves         = 0;
  let lateArrivals           = 0;
  const gracePeriodUsed        = 0;
  let totalMinutesWorked     = 0;
  let earlyDepartures        = 0;
  let unauthorizedAbsences   = 0;
  let hourlyDeductions       = 0;
  let halfDayDeductions      = 0;
  let fullDayDeductions      = 0;
  let unauthDeductions       = 0;
  let leaveAllowanceUsed     = 0;

  // Breakdown rows for detailed UI
  const lateRows: Array<{ date: string; checkInTime: string | null; deductionType: string; deductionAmount: number; leaveAbsorbed: boolean }> = [];

  for (const rec of attendance) {
    if (rec.status === 'present' || rec.status === 'late') {
      daysPresent++;
    } else if (rec.status === 'absent') {
      daysAbsent++;
      if (rec.isUnauthorizedAbsence) {
        unauthorizedAbsences++;
        unauthDeductions += rates.dailyRate;
      }
    } else if (rec.status === 'on_leave') {
      approvedLeaves++;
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

    if (rec.leaveAbsorbed)      leaveAllowanceUsed++;
    if (rec.totalMinutesWorked) totalMinutesWorked += rec.totalMinutesWorked;
    if (rec.isEarlyDeparture)   earlyDepartures++;

    if (rec.deductionType === 'hourly')   hourlyDeductions   += rates.hourlyRate;
    if (rec.deductionType === 'half_day') halfDayDeductions  += rates.halfDayRate;
    if (rec.deductionType === 'full_day') fullDayDeductions  += rates.dailyRate;
  }

  // Count ALL approved monthly-allowance leaves for this month from the LeaveRequest collection.
  // This is the authoritative source — attendance records may not exist yet for future dates.
  const approvedLeaveRequests = await LeaveRequest.find({
    userId:    targetObjectId,
    status:    'approved',
    leaveType: 'monthly_allowance',
    startDate: { $gte: monthStart, $lte: monthEnd },
  });
  const approvedFutureLeaves = approvedLeaveRequests.length;
  // Total leave days used this month (from leave requests — covers past and future)
  const totalLeaveDaysUsed = approvedLeaveRequests.reduce(
    (sum, l) => sum + (l.workingDaysCovered || 1), 0
  );

  const totalDeductions = hourlyDeductions + halfDayDeductions + fullDayDeductions + unauthDeductions;
  const estimatedSalary = Math.max(0, profile.monthlySalary - totalDeductions);

  // Days elapsed in this month so far (for "projected" note)
  const today    = new Date();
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
      id:       profile._id,
      userId:   targetUserId,
      username: typeof profile.userId === 'object' ? (profile.userId as { username: string }).username : '',
      employeeId: profile.employeeId,
    },
    salary: {
      baseMonthlySalary:   profile.monthlySalary,
      dailyRate:           rates.dailyRate,
      hourlyRate:          rates.hourlyRate,
      halfDayRate:         rates.halfDayRate,
    },
    attendance: {
      totalWorkingDays:      settings.monthlyWorkingDays,
      daysPresent,
      daysAbsent,
      approvedLeaves,
      approvedFutureLeaves,
      lateArrivals,
      gracePeriodUsed,
      totalHoursWorked:      Math.round((totalMinutesWorked / 60) * 100) / 100,
      earlyDepartures,
      unauthorizedAbsences,
      leaveAllowanceUsed,
      leaveAllowanceTotal:   settings.monthlyPaidLeaveAllowance,
      totalLeaveDaysUsed,
      leaveAllowanceRemaining: Math.max(0, settings.monthlyPaidLeaveAllowance - totalLeaveDaysUsed),
      lateRows,
    },
    deductions: {
      hourlyDeductions,
      halfDayDeductions,
      fullDayDeductions,
      unauthorizedAbsenceDeductions: unauthDeductions,
      totalDeductions,
    },
    estimatedSalary,
  });
}
