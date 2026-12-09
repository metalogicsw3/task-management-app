import {
    extractClientIp,
    isApprovedIp,
    localDateToUtcMidnight,
    todayPKT,
} from '@/lib/attendance';
import { verifyAuth } from '@/lib/auth';
import dbConnect from '@/lib/mongodb';
import AttendanceRecord from '@/models/AttendanceRecord';
import LeaveRequest from '@/models/LeaveRequest';
import OfficeSettings from '@/models/OfficeSettings';
import mongoose from 'mongoose';
import { NextRequest, NextResponse } from 'next/server';

/**
 * GET /api/attendance/status
 * Returns today's attendance record for the requesting user
 * plus whether the current IP is approved.
 */
export async function GET(request: NextRequest) {
  const user = await verifyAuth(request);
  if (!user) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  await dbConnect();

  let settings = await OfficeSettings.findOne();
  if (!settings) settings = await OfficeSettings.create({});

  const clientIp = extractClientIp(request);
  const ipApproved = isApprovedIp(clientIp, settings.approvedIPs);

  const todayStr = todayPKT();
  const todayMidnight = localDateToUtcMidnight(todayStr);

  const record = await AttendanceRecord.findOne({ userId: user.userId, date: todayMidnight });

  // Current month boundaries in PKT
  const pktNow = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Karachi' }));
  const monthStartPKT = new Date(pktNow.getFullYear(), pktNow.getMonth(), 1);
  const monthEndPKT   = new Date(pktNow.getFullYear(), pktNow.getMonth() + 1, 0, 23, 59, 59);

  // Monthly late count from attendance records
  const monthlyLateCount = await AttendanceRecord.countDocuments({
    userId: user.userId,
    isLate: true,
    date:   { $gte: monthStartPKT, $lte: monthEndPKT },
  });

  // Remaining leave allowance — query LeaveRequest (authoritative source).
  // AttendanceRecord.leaveAbsorbed only tracks late-penalty absorptions,
  // not actual leave days taken, so it was always showing 1 day remaining
  // even after a leave was recorded.
  const userObjectId = new mongoose.Types.ObjectId(user.userId);
  const approvedLeavesThisMonth = await LeaveRequest.find({
    userId:    userObjectId,
    status:    'approved',
    leaveType: 'monthly_allowance',
    startDate: { $gte: monthStartPKT, $lte: monthEndPKT },
  });

  const leaveDaysTaken = approvedLeavesThisMonth.reduce(
    (sum, l) => sum + (l.workingDaysCovered || 1), 0
  );

  const remainingLeaveAllowance = Math.max(
    0,
    settings.monthlyPaidLeaveAllowance - leaveDaysTaken
  );

  return NextResponse.json({
    success: true,
    today: todayStr,
    record: record || null,
    ipApproved,
    detectedIp: clientIp,
    monthlyLateCount,
    remainingLeaveAllowance,
    officeSettings: {
      officeStartTime:    settings.officeStartTime,
      officeEndTime:      settings.officeEndTime,
      gracePeriodMinutes: settings.gracePeriodMinutes,
      timezone:           settings.timezone,
    },
  });
}
