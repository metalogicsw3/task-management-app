import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import AttendanceRecord from '@/models/AttendanceRecord';
import OfficeSettings from '@/models/OfficeSettings';
import { verifyAuth } from '@/lib/auth';
import {
  extractClientIp,
  isApprovedIp,
  todayPKT,
  localDateToUtcMidnight,
  timeToMinutes,
  dateToMinutesPKT,
} from '@/lib/attendance';

export async function POST(request: NextRequest) {
  const user = await verifyAuth(request);
  if (!user) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  await dbConnect();

  let settings = await OfficeSettings.findOne();
  if (!settings) settings = await OfficeSettings.create({});

  // --- IP Validation ---
  const clientIp = extractClientIp(request);
  if (!isApprovedIp(clientIp, settings.approvedIPs)) {
    return NextResponse.json(
      {
        success: false,
        error:
          'Attendance can only be marked while connected to the office network. Please connect to the approved office Wi-Fi.',
        code: 'IP_NOT_APPROVED',
      },
      { status: 403 }
    );
  }

  const userAgent = request.headers.get('user-agent') || null;
  const now = new Date();
  const todayStr = todayPKT();
  const todayMidnight = localDateToUtcMidnight(todayStr);

  // Find today's record
  const record = await AttendanceRecord.findOne({ userId: user.userId, date: todayMidnight });

  if (!record || !record.checkInTime) {
    return NextResponse.json(
      { success: false, error: 'You have not checked in today.' },
      { status: 400 }
    );
  }

  if (record.checkOutTime) {
    return NextResponse.json(
      { success: false, error: 'Already checked out today.' },
      { status: 409 }
    );
  }

  // Calculate worked minutes
  const totalMinutesWorked = Math.round(
    (now.getTime() - record.checkInTime.getTime()) / 60000
  );

  // Check for early departure
  const officeEndMin = timeToMinutes(settings.officeEndTime);
  const checkOutMin = dateToMinutesPKT(now);
  const isEarlyDeparture = checkOutMin < officeEndMin;

  record.checkOutTime = now;
  record.totalMinutesWorked = totalMinutesWorked;
  record.isEarlyDeparture = isEarlyDeparture;
  record.checkOutIp = clientIp;
  record.checkOutDevice = userAgent;

  await record.save();

  return NextResponse.json({
    success: true,
    record,
    message: isEarlyDeparture
      ? `Checked out early (${Math.floor(totalMinutesWorked / 60)}h ${totalMinutesWorked % 60}m worked).`
      : `Checked out successfully (${Math.floor(totalMinutesWorked / 60)}h ${totalMinutesWorked % 60}m worked).`,
  });
}
