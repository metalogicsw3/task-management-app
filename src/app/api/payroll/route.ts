import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import PayrollRecord from '@/models/PayrollRecord';
import { verifyAuth } from '@/lib/auth';

/**
 * GET /api/payroll
 * Query params: year, month, userId, status
 * Admin sees all; employee sees own.
 */
export async function GET(request: NextRequest) {
  const user = await verifyAuth(request);
  if (!user) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });

  await dbConnect();

  const { searchParams } = new URL(request.url);
  const year = searchParams.get('year');
  const month = searchParams.get('month');
  const requestedUserId = searchParams.get('userId');
  const status = searchParams.get('status');

  const filter: Record<string, unknown> = {};

  if (user.role === 'admin') {
    if (requestedUserId) filter.userId = requestedUserId;
  } else {
    if (requestedUserId && requestedUserId !== user.userId) {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
    }
    filter.userId = user.userId;
  }

  if (year) filter.year = parseInt(year);
  if (month) filter.month = parseInt(month);
  if (status) filter.status = status;

  const records = await PayrollRecord.find(filter)
    .sort({ year: -1, month: -1 })
    .populate('userId', 'username email')
    .populate('approvedBy', 'username')
    .populate('finalizedBy', 'username');

  return NextResponse.json({ success: true, records });
}
