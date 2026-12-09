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
  const { action, adminNote } = body;

  if (action === 'cancel') {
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

  // Admin-only actions below
  if (user.role !== 'admin') {
    return NextResponse.json({ success: false, error: 'Admin access required' }, { status: 403 });
  }

  if (action === 'approve') {
    leave.status = 'approved';
    leave.adminNote = adminNote || null;
    leave.reviewedBy = user.userId as unknown as typeof leave.reviewedBy;
    leave.reviewedAt = new Date();
    await leave.save();

    // Mark attendance records for covered dates as on_leave
    const cursor = new Date(leave.startDate);
    while (cursor <= leave.endDate) {
      const dateStr = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}-${String(cursor.getDate()).padStart(2, '0')}`;
      const dateMidnight = localDateToUtcMidnight(dateStr);
      await AttendanceRecord.findOneAndUpdate(
        { userId: leave.userId, date: dateMidnight },
        { $set: { status: 'on_leave', deductionType: 'none', deductionAmount: 0 } },
        { upsert: false }
      );
      cursor.setDate(cursor.getDate() + 1);
    }
    return NextResponse.json({ success: true, leave });
  }

  if (action === 'reject') {
    const wasApproved = leave.status === 'approved';
    leave.status = 'rejected';
    leave.adminNote = adminNote || null;
    leave.reviewedBy = user.userId as unknown as typeof leave.reviewedBy;
    leave.reviewedAt = new Date();
    await leave.save();

    // If it was previously approved, revert on_leave attendance records
    if (wasApproved) {
      await revertAttendanceLeaveStatus(leave.userId.toString(), leave.startDate, leave.endDate);
    }
    return NextResponse.json({ success: true, leave });
  }

  return NextResponse.json({ success: false, error: 'Invalid action' }, { status: 400 });
}

/** DELETE /api/leaves/[id] — Admin can delete any leave; resets attendance records */
export async function DELETE(request: NextRequest, { params }: { params: Params }) {
  const user = await verifyAuth(request);
  if (!user) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });

  const { id } = await params;
  await dbConnect();

  const leave = await LeaveRequest.findById(id);
  if (!leave) return NextResponse.json({ success: false, error: 'Not found' }, { status: 404 });

  // Employees can only delete their own pending leaves
  if (user.role !== 'admin') {
    if (leave.userId.toString() !== user.userId) {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
    }
    if (leave.status !== 'pending') {
      return NextResponse.json({ success: false, error: 'Only pending leaves can be deleted.' }, { status: 400 });
    }
  }

  // If the leave was approved, revert the attendance records for those dates
  // so the employee's attendance status and leave balance are reset correctly.
  if (leave.status === 'approved') {
    await revertAttendanceLeaveStatus(leave.userId.toString(), leave.startDate, leave.endDate);
  }

  await leave.deleteOne();
  return NextResponse.json({ success: true });
}

/**
 * Revert attendance records that were set to on_leave back to absent
 * (we don't know their original status, so absent is the safe default —
 * admin can correct individually if needed).
 */
async function revertAttendanceLeaveStatus(
  userId: string,
  startDate: Date,
  endDate: Date
) {
  const cursor = new Date(startDate);
  while (cursor <= endDate) {
    const dateStr = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}-${String(cursor.getDate()).padStart(2, '0')}`;
    const dateMidnight = localDateToUtcMidnight(dateStr);

    // Only revert records that are currently on_leave — don't touch records
    // that may have been manually corrected to something else.
    await AttendanceRecord.findOneAndUpdate(
      { userId, date: dateMidnight, status: 'on_leave' },
      { $set: { status: 'absent' } },
      { upsert: false }
    );

    cursor.setDate(cursor.getDate() + 1);
  }
}
