import { extractClientIp, isWithinOfficeDeviceWindow } from '@/lib/attendance';
import { verifyAuth } from '@/lib/auth';
import dbConnect from '@/lib/mongodb';
import { OFFICE_DEVICE_COOKIE, isOfficeDevice, setOfficeDeviceCookie } from '@/lib/office-device';
import OfficeSettings from '@/models/OfficeSettings';
import { NextRequest, NextResponse } from 'next/server';

/**
 * POST — sent every few minutes by the trusted office computer while the CRM is
 * open. Records the public IP it connects from as the current office IP, so a
 * changing (non-static) office IP keeps working for attendance.
 *
 * Works for whoever is logged in on that computer: trust comes from the
 * office-device cookie, not from the user.
 */
export async function POST(request: NextRequest) {
  const user = await verifyAuth(request);
  if (!user) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });

  await dbConnect();
  const settings = await OfficeSettings.findOne().select('+officeDeviceTokenHash');
  if (!settings || !isOfficeDevice(request, settings.officeDeviceTokenHash)) {
    return NextResponse.json(
      { success: false, error: 'This computer is not the office computer.', code: 'NOT_OFFICE_DEVICE' },
      { status: 403 }
    );
  }

  const ip = extractClientIp(request);
  const withinWindow = isWithinOfficeDeviceWindow(settings);
  if (ip && withinWindow) {
    settings.officeDeviceIp = ip;
    settings.officeDeviceLastSeenAt = new Date();
    await settings.save();
  }

  const response = NextResponse.json({
    success: true,
    updated: Boolean(ip && withinWindow),
    reason: !ip ? 'ip_unknown' : withinWindow ? undefined : 'outside_office_hours',
    officeDeviceIp: settings.officeDeviceIp,
  });
  // Slide the cookie's expiry so the office computer stays registered indefinitely.
  setOfficeDeviceCookie(response, request.cookies.get(OFFICE_DEVICE_COOKIE)!.value);
  return response;
}
