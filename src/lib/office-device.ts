import { createHash, randomBytes, timingSafeEqual } from 'crypto';
import type { NextRequest, NextResponse } from 'next/server';

/**
 * The trusted office computer holds a random secret in this httpOnly cookie.
 * Only its SHA-256 hash is stored in OfficeSettings.officeDeviceTokenHash.
 * The cookie is scoped to the office-device routes so it is not sent elsewhere.
 */
export const OFFICE_DEVICE_COOKIE = 'office-device';
const COOKIE_PATH = '/api/office-settings/office-device';
const MAX_AGE_SECONDS = 400 * 24 * 60 * 60; // browser maximum; refreshed on every heartbeat

export function newOfficeDeviceToken(): string {
  return randomBytes(32).toString('base64url');
}

export function hashOfficeDeviceToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/** True when the request carries the cookie of the registered office computer. */
export function isOfficeDevice(request: NextRequest, storedHash: string | null | undefined): boolean {
  const token = request.cookies.get(OFFICE_DEVICE_COOKIE)?.value;
  if (!token || !storedHash) return false;
  const a = Buffer.from(hashOfficeDeviceToken(token), 'hex');
  const b = Buffer.from(storedHash, 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
}

export function setOfficeDeviceCookie(response: NextResponse, token: string) {
  response.cookies.set(OFFICE_DEVICE_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: COOKIE_PATH,
    maxAge: MAX_AGE_SECONDS,
  });
}

export function clearOfficeDeviceCookie(response: NextResponse) {
  response.cookies.set(OFFICE_DEVICE_COOKIE, '', { path: COOKIE_PATH, maxAge: 0 });
}
