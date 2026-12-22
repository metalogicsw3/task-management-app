import { extractClientIp } from '@/lib/attendance';
import { verifyAuth } from '@/lib/auth';
import dbConnect from '@/lib/mongodb';
import {
  clearOfficeDeviceCookie,
  hashOfficeDeviceToken,
  isOfficeDevice,
  newOfficeDeviceToken,
  setOfficeDeviceCookie,
} from '@/lib/office-device';
import OfficeSettings from '@/models/OfficeSettings';
import { NextRequest, NextResponse } from 'next/server';

async function requireAdmin(request: NextRequest) {
  const user = await verifyAuth(request);
  if (!user) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  if (user.role !== 'admin') {
    return NextResponse.json({ success: false, error: 'Admin access required' }, { status: 403 });
  }
  return null;
}

async function loadSettings() {
  await dbConnect();
  return (
    (await OfficeSettings.findOne().select('+officeDeviceTokenHash')) ||
    (await OfficeSettings.create({}))
  );
}

function deviceStatus(settings: InstanceType<typeof OfficeSettings>) {
  return {
    registered: Boolean(settings.officeDeviceTokenHash),
    officeDeviceIp: settings.officeDeviceIp ?? null,
    officeDeviceLastSeenAt: settings.officeDeviceLastSeenAt ?? null,
    officeDeviceRegisteredAt: settings.officeDeviceRegisteredAt ?? null,
  };
}

/** GET — office computer status, whether this browser is it, and this browser's public IP. Admin only. */
export async function GET(request: NextRequest) {
  const denied = await requireAdmin(request);
  if (denied) return denied;
  const settings = await loadSettings();
  return NextResponse.json({
    success: true,
    ...deviceStatus(settings),
    isThisDevice: isOfficeDevice(request, settings.officeDeviceTokenHash),
    detectedIp: extractClientIp(request),
  });
}

/** POST — mark this browser as the trusted office computer (replaces any previous one). Admin only. */
export async function POST(request: NextRequest) {
  const denied = await requireAdmin(request);
  if (denied) return denied;
  const ip = extractClientIp(request);
  if (!ip) {
    return NextResponse.json({ success: false, error: 'Could not detect this computer’s IP address.' }, { status: 400 });
  }
  const settings = await loadSettings();
  const token = newOfficeDeviceToken();
  const now = new Date();
  settings.officeDeviceTokenHash = hashOfficeDeviceToken(token);
  settings.officeDeviceIp = ip;
  settings.officeDeviceLastSeenAt = now;
  settings.officeDeviceRegisteredAt = now;
  await settings.save();

  const response = NextResponse.json({ success: true, ...deviceStatus(settings), isThisDevice: true, detectedIp: ip });
  setOfficeDeviceCookie(response, token);
  return response;
}

/** DELETE — stop trusting the office computer and forget its IP. Admin only. */
export async function DELETE(request: NextRequest) {
  const denied = await requireAdmin(request);
  if (denied) return denied;
  const settings = await loadSettings();
  settings.officeDeviceTokenHash = null;
  settings.officeDeviceIp = null;
  settings.officeDeviceLastSeenAt = null;
  settings.officeDeviceRegisteredAt = null;
  await settings.save();

  const response = NextResponse.json({ success: true, ...deviceStatus(settings), isThisDevice: false, detectedIp: extractClientIp(request) });
  clearOfficeDeviceCookie(response);
  return response;
}
