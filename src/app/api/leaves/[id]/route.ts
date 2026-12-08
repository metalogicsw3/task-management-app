import { localDateToUtcMidnight } from '@/lib/attendance';
import { verifyAuth } from '@/lib/auth';
import dbConnect from '@/lib/mongodb';
import AttendanceRecord from '@/models/AttendanceRecord';
import LeaveRequest from '@/models/LeaveRequest';
import { NextRequest, NextResponse } from 'next/server';

type Params = Promise<{ id: string }>;

/** PATCH /api/leaves/[id] — Admin approves/rejects; employee can cancel pending */
export async function PATCH(request: NextRequest, { params }: { params: Params }) {
  const user = await verifyAuth(request);
  if (!user) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });

  const { id } = await params;
  await dbConnect();

  const leave = await LeaveRequest.findById(id);
  if (!leave) return NextResponse.json({ success: false, error: 'Leave not found' }, { status: 404 });

  const body = await request.json();
  const { action, adminNote } = body; // action: 'approve' | 'reject' | 'cancel'

  if (action === 'cancel') {
    // Employee can cancel their own pending leaves only
    if (leave.userId.toString() !== user.userId && user.role !== 'admin') {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
    }
    if (leave.status !== 'pending') {
      return NextResponse.json(
        { success: false, error: 'Only pending leaves can be cancelled.' },
        { status: 400 }
      );
    }
    leave.status = 'rejected';
    leave.adminNote = 'Cancelled by employee';
    await leave.save();
    return NextResponse.json({ success: true, leave });
  }

  // Admin actions
  if (user.role !== 'admin') {
    return NextResponse.json({ success: false, error: 'Admin access required' }, { status: 403 });
  }

  if (action === 'approve') {
    leave.status = 'approved';
    leave.adminNote = adminNote || null;
    leave.reviewedBy = user.userId as unknown as typeof leave.reviewedBy;
    leave.reviewedAt = new Date();
    await leave.save();

    // Update attendance records for the approved dates to on_leave
    const cursor = new Date(leave.startDate);
    while (cursor <= leave.endDate) {
      const dateStr = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}-${String(cursor.getDate()).padStart(2, '0')}`;
      const dateMidnight = localDateToUtcMidnight(dateStr);

      await AttendanceRecord.findOneAndUpdate(
        { userId: leave.userId, date: dateMidnight },
        {
          $set: {
            status: 'on_leave',
            deductionType: 'none',
            deductionAmount: 0,
          },
        },
        { upsert: false }
      );

      cursor.setDate(cursor.getDate() + 1);
    }

    return NextResponse.json({ success: true, leave });
  }

  if (action === 'reject') {
    leave.status = 'rejected';
    leave.adminNote = adminNote || null;
    leave.reviewedBy = user.userId as unknown as typeof leave.reviewedBy;
    leave.reviewedAt = new Date();
    await leave.save();
    return NextResponse.json({ success: true, leave });
  }

  return NextResponse.json({ success: false, error: 'Invalid action' }, { status: 400 });
}

/** DELETE /api/leaves/[id] — Employee can delete pending own leave */
export async function DELETE(request: NextRequest, { params }: { params: Params }) {
  const user = await verifyAuth(request);
  if (!user) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });

  const { id } = await params;
  await dbConnect();

  const leave = await LeaveRequest.findById(id);
  if (!leave) return NextResponse.json({ success: false, error: 'Not found' }, { status: 404 });

  if (leave.userId.toString() !== user.userId && user.role !== 'admin') {
    return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
  }

  if (leave.status !== 'pending' && user.role !== 'admin') {
    return NextResponse.json({ success: false, error: 'Cannot delete non-pending leave' }, { status: 400 });
  }

  await leave.deleteOne();
  return NextResponse.json({ success: true });
}
