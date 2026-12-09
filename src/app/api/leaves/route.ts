import { countWorkingDays, todayPKT } from '@/lib/attendance';
import { verifyAuth } from '@/lib/auth';
import dbConnect from '@/lib/mongodb';
import LeaveRequest from '@/models/LeaveRequest';
import OfficeSettings from '@/models/OfficeSettings';
import mongoose from 'mongoose';
import { NextRequest, NextResponse } from 'next/server';

/** GET /api/leaves */
export async function GET(request: NextRequest) {
  const user = await verifyAuth(request);
  if (!user) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });

  await dbConnect();

  const { searchParams } = new URL(request.url);
  const requestedUserId = searchParams.get('userId');
  const status = searchParams.get('status');

  const filter: Record<string, unknown> = {};

  if (user.role === 'admin') {
    if (requestedUserId) {
      filter.userId = new mongoose.Types.ObjectId(requestedUserId);
    }
  } else {
    if (requestedUserId && requestedUserId !== user.userId) {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
    }
    filter.userId = new mongoose.Types.ObjectId(user.userId);
  }

  if (status) filter.status = status;

  const leaves = await LeaveRequest.find(filter)
    .sort({ createdAt: -1 })
    .populate('userId', 'username email')
    .populate('reviewedBy', 'username');

  return NextResponse.json({ success: true, leaves });
}

/** POST /api/leaves — Employee applies for leave, or admin records one on behalf of an employee */
export async function POST(request: NextRequest) {
  const user = await verifyAuth(request);
  if (!user) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });

  await dbConnect();

  let settings = await OfficeSettings.findOne();
  if (!settings) settings = await OfficeSettings.create({});

  const body = await request.json();
  const { startDate, endDate, reason, leaveType, duration, userId: bodyUserId, autoApprove } = body;

  if (!startDate || !endDate || !reason?.trim()) {
    return NextResponse.json(
      { success: false, error: 'startDate, endDate, and reason are required' },
      { status: 400 }
    );
  }

  const start = new Date(startDate);
  const end = new Date(endDate);

  if (start > end) {
    return NextResponse.json(
      { success: false, error: 'startDate must be before or equal to endDate' },
      { status: 400 }
    );
  }

  // Admins can submit on behalf of any employee (bodyUserId) and bypass advance-notice
  const isAdmin = user.role === 'admin';
  const targetUserId = isAdmin && bodyUserId ? bodyUserId : user.userId;
  // Always use ObjectId for DB queries to avoid string vs ObjectId mismatch
  const targetObjectId = new mongoose.Types.ObjectId(targetUserId);

  // Advance notice check — employees only, not admins
  if (!isAdmin) {
    const today = new Date(todayPKT());
    const daysAhead = Math.floor((start.getTime() - today.getTime()) / 86400000);
    if (daysAhead < settings.leaveAdvanceNoticeDays) {
      return NextResponse.json(
        {
          success: false,
          error: `Leave must be requested at least ${settings.leaveAdvanceNoticeDays} days in advance.`,
        },
        { status: 400 }
      );
    }
  }

  // Monthly allowance check — employees only; admins can override
  if (!isAdmin && (leaveType === 'monthly_allowance' || !leaveType)) {
    const monthStart = new Date(start.getFullYear(), start.getMonth(), 1);
    const monthEnd = new Date(start.getFullYear(), start.getMonth() + 1, 0, 23, 59, 59);

    const usedAllowance = await LeaveRequest.countDocuments({
      userId: targetObjectId,
      leaveType: 'monthly_allowance',
      status: 'approved',
      startDate: { $gte: monthStart, $lte: monthEnd },
    });

    if (usedAllowance >= settings.monthlyPaidLeaveAllowance) {
      return NextResponse.json(
        { success: false, error: 'Monthly paid leave allowance already used for this month.' },
        { status: 400 }
      );
    }
  }

  const workingDaysCovered = countWorkingDays(start, end, settings.workingDays);

  // Admin can create a leave as already-approved (retroactive/backdated)
  const status = isAdmin && autoApprove ? 'approved' : 'pending';

  const leave = await LeaveRequest.create({
    userId: targetObjectId,
    leaveType: leaveType || 'monthly_allowance',
    duration: duration || 'full_day',
    startDate: start,
    endDate: end,
    workingDaysCovered,
    reason: reason.trim(),
    status,
    ...(isAdmin && autoApprove
      ? { reviewedBy: user.userId, reviewedAt: new Date(), adminNote: 'Created and approved by admin' }
      : {}),
  });

  // If auto-approved, also mark attendance records as on_leave for covered dates
  if (isAdmin && autoApprove) {
    const { localDateToUtcMidnight } = await import('@/lib/attendance');
    const AttendanceRecord = (await import('@/models/AttendanceRecord')).default;
    const cursor = new Date(start);
    while (cursor <= end) {
      const dateStr = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}-${String(cursor.getDate()).padStart(2, '0')}`;
      const dateMidnight = localDateToUtcMidnight(dateStr);
      await AttendanceRecord.findOneAndUpdate(
        { userId: targetObjectId, date: dateMidnight },
        { $set: { status: 'on_leave', deductionType: 'none', deductionAmount: 0 } },
        { upsert: false }
      );
      cursor.setDate(cursor.getDate() + 1);
    }
  }

  const populated = await leave.populate('userId', 'username email');
  return NextResponse.json({ success: true, leave: populated }, { status: 201 });
}
