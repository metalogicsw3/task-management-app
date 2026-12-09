import {
    classifyCheckIn,
    computeDeductionAmount,
    computeSalaryRates,
    dateToMinutesPKT,
    localDateToUtcMidnight,
    resolveDeduction,
} from '@/lib/attendance';
import { verifyAuth } from '@/lib/auth';
import dbConnect from '@/lib/mongodb';
import AttendanceRecord from '@/models/AttendanceRecord';
import EmployeeProfile from '@/models/EmployeeProfile';
import OfficeSettings from '@/models/OfficeSettings';
import { NextRequest, NextResponse } from 'next/server';

/**
 * PATCH /api/attendance/admin
 * Admin manually corrects an attendance record. Requires a reason.
 *
 * Body: { recordId, checkInTime?, checkOutTime?, status?, reason (required), isUnauthorizedAbsence? }
 */
export async function PATCH(request: NextRequest) {
  const user = await verifyAuth(request);
  if (!user) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  if (user.role !== 'admin') {
    return NextResponse.json({ success: false, error: 'Admin access required' }, { status: 403 });
  }

  await dbConnect();

  const body = await request.json();
  const { recordId, checkInTime, checkOutTime, status, reason, isUnauthorizedAbsence } = body;

  if (!recordId || !reason?.trim()) {
    return NextResponse.json(
      { success: false, error: 'recordId and reason are required for manual corrections' },
      { status: 400 }
    );
  }

  const record = await AttendanceRecord.findById(recordId);
  if (!record) {
    return NextResponse.json({ success: false, error: 'Record not found' }, { status: 404 });
  }

  // Apply changes
  if (checkInTime !== undefined) {
    record.checkInTime = checkInTime ? new Date(checkInTime) : null;
  }
  if (checkOutTime !== undefined) {
    record.checkOutTime = checkOutTime ? new Date(checkOutTime) : null;
  }
  if (status !== undefined) {
    record.status = status;
  }
  if (isUnauthorizedAbsence !== undefined) {
    record.isUnauthorizedAbsence = isUnauthorizedAbsence;
  }

  // Recalculate late/deduction if check-in changed
  if (checkInTime !== undefined && record.checkInTime) {
    let settings = await OfficeSettings.findOne();
    if (!settings) settings = await OfficeSettings.create({});

    const classification = classifyCheckIn(record.checkInTime, settings);
    record.isLate = classification.isLate;

    if (classification.isLate) {
      const checkInMin = dateToMinutesPKT(record.checkInTime);
      const pktDate = new Date(
        record.checkInTime.toLocaleString('en-US', { timeZone: 'Asia/Karachi' })
      );
      const monthStartPKT = new Date(pktDate.getFullYear(), pktDate.getMonth(), 1);
      const monthEndPKT = new Date(pktDate.getFullYear(), pktDate.getMonth() + 1, 0, 23, 59, 59);

      const priorLates = await AttendanceRecord.countDocuments({
        userId: record.userId,
        isLate: true,
        date: { $gte: monthStartPKT, $lte: monthEndPKT },
        _id: { $ne: record._id },
      });

      const usedLeave = await AttendanceRecord.countDocuments({
        userId: record.userId,
        leaveAbsorbed: true,
        date: { $gte: monthStartPKT, $lte: monthEndPKT },
        _id: { $ne: record._id },
      });

      const remainingLeave = Math.max(0, settings.monthlyPaidLeaveAllowance - usedLeave);
      const resolution = resolveDeduction(
        priorLates,
        classification.rawDeductionType,
        settings,
        remainingLeave,
        checkInMin
      );

      record.deductionType = resolution.deductionType;
      record.leaveAbsorbed = resolution.leaveAbsorbed;

      const profile = await EmployeeProfile.findOne({ userId: record.userId, isActive: true });
      if (profile) {
        const rates = computeSalaryRates(profile.monthlySalary);
        record.deductionAmount = computeDeductionAmount(resolution.deductionType, rates);
      }
    } else {
      record.isLate = false;
      record.deductionType = 'none';
      record.deductionAmount = 0;
      record.leaveAbsorbed = false;
    }
  }

  // Recalculate worked minutes
  if (record.checkInTime && record.checkOutTime) {
    record.totalMinutesWorked = Math.round(
      (record.checkOutTime.getTime() - record.checkInTime.getTime()) / 60000
    );
  }

  record.adminCorrectionNote = reason.trim();
  await record.save();

  return NextResponse.json({ success: true, record });
}

/**
 * POST /api/attendance/admin
 * Admin creates an attendance record for a past date (manual entry).
 */
export async function POST(request: NextRequest) {
  const user = await verifyAuth(request);
  if (!user) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  if (user.role !== 'admin') {
    return NextResponse.json({ success: false, error: 'Admin access required' }, { status: 403 });
  }

  await dbConnect();

  const body = await request.json();
  const { userId, date, checkInTime, checkOutTime, status, reason, isUnauthorizedAbsence } = body;

  if (!userId || !date || !status || !reason?.trim()) {
    return NextResponse.json(
      { success: false, error: 'userId, date, status, and reason are required' },
      { status: 400 }
    );
  }

  const dateMidnight = localDateToUtcMidnight(date);

  // Check for existing
  const existing = await AttendanceRecord.findOne({ userId, date: dateMidnight });
  if (existing) {
    return NextResponse.json(
      { success: false, error: 'Record already exists for this date. Use PATCH to correct it.' },
      { status: 409 }
    );
  }

  // Auto-calculate late flag and deductions from check-in time
  let isLate = false;
  let deductionType: 'none' | 'hourly' | 'half_day' | 'full_day' = 'none';
  let deductionAmount = 0;
  let monthlyLateCount = 0;
  let leaveAbsorbed = false;

  if (checkInTime && (status === 'present' || status === 'late')) {
    let settings = await OfficeSettings.findOne();
    if (!settings) settings = await OfficeSettings.create({});

    const checkInDate = new Date(checkInTime);
    const classification = classifyCheckIn(checkInDate, settings);
    isLate = classification.isLate;

    if (isLate) {
      const checkInMin = dateToMinutesPKT(checkInDate);
      const pktDate = new Date(checkInDate.toLocaleString('en-US', { timeZone: 'Asia/Karachi' }));
      const monthStartPKT = new Date(pktDate.getFullYear(), pktDate.getMonth(), 1);
      const monthEndPKT = new Date(pktDate.getFullYear(), pktDate.getMonth() + 1, 0, 23, 59, 59);

      const priorLates = await AttendanceRecord.countDocuments({
        userId,
        isLate: true,
        date: { $gte: monthStartPKT, $lte: monthEndPKT },
      });
      monthlyLateCount = priorLates + 1;

      const usedLeave = await AttendanceRecord.countDocuments({
        userId,
        leaveAbsorbed: true,
        date: { $gte: monthStartPKT, $lte: monthEndPKT },
      });
      const remainingLeave = Math.max(0, settings.monthlyPaidLeaveAllowance - usedLeave);
      const resolution = resolveDeduction(
        priorLates,
        classification.rawDeductionType,
        settings,
        remainingLeave,
        checkInMin
      );
      deductionType = resolution.deductionType;
      leaveAbsorbed = resolution.leaveAbsorbed;

      const profile = await EmployeeProfile.findOne({ userId, isActive: true });
      if (profile) {
        const rates = computeSalaryRates(profile.monthlySalary);
        deductionAmount = computeDeductionAmount(deductionType, rates);
      }
    }
  }

  // Calculate worked minutes if both times provided
  let totalMinutesWorked: number | null = null;
  if (checkInTime && checkOutTime) {
    totalMinutesWorked = Math.round(
      (new Date(checkOutTime).getTime() - new Date(checkInTime).getTime()) / 60000
    );
  }

  const record = await AttendanceRecord.create({
    userId,
    date: dateMidnight,
    checkInTime: checkInTime ? new Date(checkInTime) : null,
    checkOutTime: checkOutTime ? new Date(checkOutTime) : null,
    status: isLate ? 'late' : status,
    isLate,
    monthlyLateCount,
    deductionType,
    deductionAmount,
    leaveAbsorbed,
    totalMinutesWorked,
    isUnauthorizedAbsence: isUnauthorizedAbsence || false,
    adminCorrectionNote: reason.trim(),
  });

  return NextResponse.json({ success: true, record }, { status: 201 });
}
