import {
    classifyCheckIn,
    computeDeductionAmount,
    computeSalaryRates,
    dateToMinutesPKT,
    extractClientIp,
    isApprovedIp,
    isWorkingDay,
    localDateToUtcMidnight,
    resolveDeduction,
    todayPKT,
} from '@/lib/attendance';
import { verifyAuth } from '@/lib/auth';
import dbConnect from '@/lib/mongodb';
import AttendanceRecord from '@/models/AttendanceRecord';
import EmployeeProfile from '@/models/EmployeeProfile';
import OfficeSettings from '@/models/OfficeSettings';
import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  const user = await verifyAuth(request);
  if (!user) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  await dbConnect();

  // --- Office settings ---
  let settings = await OfficeSettings.findOne();
  if (!settings) settings = await OfficeSettings.create({});

  // --- IP Validation (server-side, cannot be bypassed by client) ---
  const clientIp = extractClientIp(request);
  if (!isApprovedIp(clientIp, settings.approvedIPs)) {
    return NextResponse.json(
      {
        success: false,
        error:
          'Attendance can only be marked while connected to the office network. Please connect to the approved office Wi-Fi.',
        code: 'IP_NOT_APPROVED',
        detectedIp: clientIp,
      },
      { status: 403 }
    );
  }

  const userAgent = request.headers.get('user-agent') || null;

  // --- Date/time ---
  const now = new Date();
  const todayStr = todayPKT();
  const todayMidnight = localDateToUtcMidnight(todayStr);

  // --- Must be a working day ---
  if (!isWorkingDay(now, settings.workingDays)) {
    return NextResponse.json(
      { success: false, error: 'Today is not a working day.' },
      { status: 400 }
    );
  }

  // --- Prevent duplicate check-in ---
  const existing = await AttendanceRecord.findOne({ userId: user.userId, date: todayMidnight });
  if (existing) {
    if (existing.checkInTime) {
      return NextResponse.json(
        { success: false, error: 'Already checked in today.' },
        { status: 409 }
      );
    }
    // Record exists (e.g. admin pre-created) but no check-in yet — update it
  }

  // --- Employee profile for salary ---
  const profile = await EmployeeProfile.findOne({ userId: user.userId, isActive: true });
  if (!profile) {
    return NextResponse.json(
      { success: false, error: 'No active employee profile found. Contact admin.' },
      { status: 400 }
    );
  }

  // --- Classify check-in ---
  const classification = classifyCheckIn(now, settings);
  const checkInMin = dateToMinutesPKT(now);

  let deductionType: 'none' | 'hourly' | 'half_day' | 'full_day' = 'none';
  let leaveAbsorbed = false;
  let monthlyLateCount = 0;

  if (classification.isLate) {
    // Count prior lates this month (adjusted for PKT)
    const pktNow = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Karachi' }));
    const monthStartPKT = new Date(pktNow.getFullYear(), pktNow.getMonth(), 1);
    const monthEndPKT = new Date(pktNow.getFullYear(), pktNow.getMonth() + 1, 0, 23, 59, 59);

    const priorLates = await AttendanceRecord.countDocuments({
      userId: user.userId,
      isLate: true,
      date: { $gte: monthStartPKT, $lte: monthEndPKT },
    });
    monthlyLateCount = priorLates + 1;

    // Calculate remaining leave allowance for this month
    const usedLeaveThisMonth = await AttendanceRecord.countDocuments({
      userId: user.userId,
      leaveAbsorbed: true,
      date: { $gte: monthStartPKT, $lte: monthEndPKT },
    });
    const remainingLeave = Math.max(
      0,
      settings.monthlyPaidLeaveAllowance - usedLeaveThisMonth
    );

    const resolution = resolveDeduction(
      priorLates,
      classification.rawDeductionType,
      settings,
      remainingLeave,
      checkInMin
    );
    deductionType = resolution.deductionType;
    leaveAbsorbed = resolution.leaveAbsorbed;
  }

  const rates = computeSalaryRates(profile.monthlySalary);
  const deductionAmount = computeDeductionAmount(deductionType, rates);

  // Determine status
  const status: 'present' | 'late' = classification.isLate ? 'late' : 'present';

  // --- Upsert attendance record ---
  const attendanceData = {
    userId: user.userId,
    date: todayMidnight,
    checkInTime: now,
    status,
    isLate: classification.isLate,
    monthlyLateCount: classification.isLate ? monthlyLateCount : 0,
    deductionType,
    deductionAmount,
    leaveAbsorbed,
    checkInIp: clientIp,
    checkInDevice: userAgent,
    isUnauthorizedAbsence: false,
  };

  let record;
  if (existing) {
    Object.assign(existing, attendanceData);
    record = await existing.save();
  } else {
    record = await AttendanceRecord.create(attendanceData);
  }

  return NextResponse.json({
    success: true,
    record,
    message: classification.isLate
      ? `Checked in late. ${deductionType !== 'none' ? `Deduction applied: ${deductionType.replace('_', ' ')}.` : leaveAbsorbed ? 'Monthly leave allowance used.' : 'Within monthly late allowance.'}`
      : classification.isGrace
      ? 'Checked in during grace period.'
      : 'Checked in on time.',
  });
}
