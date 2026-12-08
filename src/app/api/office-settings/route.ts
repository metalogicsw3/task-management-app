import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import OfficeSettings from '@/models/OfficeSettings';
import { verifyAuth } from '@/lib/auth';

/** GET /api/office-settings — All authenticated users can read settings */
export async function GET(request: NextRequest) {
  const user = await verifyAuth(request);
  if (!user) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  await dbConnect();
  let settings = await OfficeSettings.findOne();
  if (!settings) {
    settings = await OfficeSettings.create({});
  }

  return NextResponse.json({ success: true, settings });
}

/** PUT /api/office-settings — Admin only */
export async function PUT(request: NextRequest) {
  const user = await verifyAuth(request);
  if (!user) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }
  if (user.role !== 'admin') {
    return NextResponse.json({ success: false, error: 'Admin access required' }, { status: 403 });
  }

  await dbConnect();

  const body = await request.json();

  // Whitelist allowed fields
  const allowed = [
    'timezone',
    'workingDays',
    'officeStartTime',
    'officeEndTime',
    'gracePeriodMinutes',
    'monthlyWorkingDays',
    'dailyWorkingHours',
    'monthlyPaidLeaveAllowance',
    'lateAllowancePerMonth',
    'lateAllowanceScope',
    'allowFullDayLeaveAbsorption',
    'approvedIPs',
    'leaveAdvanceNoticeDays',
  ];

  const update: Record<string, unknown> = {};
  for (const key of allowed) {
    if (body[key] !== undefined) update[key] = body[key];
  }

  const settings = await OfficeSettings.findOneAndUpdate(
    {},
    { $set: update },
    { new: true, upsert: true }
  );

  return NextResponse.json({ success: true, settings });
}
