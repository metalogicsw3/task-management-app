import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import AttendanceRecord from '@/models/AttendanceRecord';
import { verifyAuth } from '@/lib/auth';

/**
 * GET /api/attendance
 *
 * Query params:
 *   userId  — filter by user (admin only for other users)
 *   month   — "YYYY-MM"
 *   date    — "YYYY-MM-DD"
 *   status  — attendance status
 *   page    — pagination (default 1)
 *   limit   — (default 50)
 */
export async function GET(request: NextRequest) {
  const user = await verifyAuth(request);
  if (!user) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  await dbConnect();

  const { searchParams } = new URL(request.url);
  const requestedUserId = searchParams.get('userId');
  const month = searchParams.get('month'); // "YYYY-MM"
  const date = searchParams.get('date'); // "YYYY-MM-DD"
  const status = searchParams.get('status');
  const page = Math.max(1, parseInt(searchParams.get('page') || '1'));
  const limit = Math.min(200, parseInt(searchParams.get('limit') || '50'));

  // Authorization: non-admins can only query their own records
  let targetUserId: string;
  if (user.role === 'admin') {
    targetUserId = requestedUserId || user.userId;
  } else {
    if (requestedUserId && requestedUserId !== user.userId) {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
    }
    targetUserId = user.userId;
  }

  // Build filter
  const filter: Record<string, unknown> = {};

  if (user.role !== 'admin' || requestedUserId) {
    filter.userId = targetUserId;
  }

  if (date) {
    const start = new Date(`${date}T00:00:00+05:00`);
    const end = new Date(`${date}T23:59:59+05:00`);
    filter.date = { $gte: start, $lte: end };
  } else if (month) {
    const [y, m] = month.split('-').map(Number);
    const start = new Date(y, m - 1, 1);
    const end = new Date(y, m, 0, 23, 59, 59);
    filter.date = { $gte: start, $lte: end };
  }

  if (status) {
    filter.status = status;
  }

  const skip = (page - 1) * limit;
  const [records, total] = await Promise.all([
    AttendanceRecord.find(filter)
      .sort({ date: -1, createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('userId', 'username email'),
    AttendanceRecord.countDocuments(filter),
  ]);

  return NextResponse.json({
    success: true,
    records,
    total,
    page,
    totalPages: Math.ceil(total / limit),
  });
}
