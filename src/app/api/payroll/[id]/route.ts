import { verifyAuth } from '@/lib/auth';
import dbConnect from '@/lib/mongodb';
import PayrollRecord from '@/models/PayrollRecord';
import { NextRequest, NextResponse } from 'next/server';

type Params = Promise<{ id: string }>;

/** GET /api/payroll/[id] */
export async function GET(request: NextRequest, { params }: { params: Params }) {
  const user = await verifyAuth(request);
  if (!user) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });

  const { id } = await params;
  await dbConnect();

  const record = await PayrollRecord.findById(id)
    .populate('userId', 'username email')
    .populate('approvedBy', 'username')
    .populate('finalizedBy', 'username');

  if (!record) return NextResponse.json({ success: false, error: 'Not found' }, { status: 404 });

  // Non-admin can only view own record
  if (user.role !== 'admin' && record.userId?._id?.toString() !== user.userId) {
    return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
  }

  return NextResponse.json({ success: true, record });
}

/**
 * PATCH /api/payroll/[id]
 * Actions: 'approve', 'finalize', 'add_adjustment', 'correct'
 * All admin only.
 */
export async function PATCH(request: NextRequest, { params }: { params: Params }) {
  const user = await verifyAuth(request);
  if (!user) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  if (user.role !== 'admin') {
    return NextResponse.json({ success: false, error: 'Admin access required' }, { status: 403 });
  }

  const { id } = await params;
  await dbConnect();

  const record = await PayrollRecord.findById(id);
  if (!record) return NextResponse.json({ success: false, error: 'Not found' }, { status: 404 });

  const body = await request.json();
  const { action, note, adjustment } = body;

  const auditEntry = {
    action,
    performedBy: user.userId,
    performedAt: new Date(),
    note: note || '',
    previousStatus: record.status,
  };

  if (action === 'approve') {
    if (record.status !== 'draft') {
      return NextResponse.json({ success: false, error: 'Only draft payrolls can be approved' }, { status: 400 });
    }
    record.status = 'approved';
    record.approvedBy = user.userId as never;
    record.approvedAt = new Date();
    (auditEntry as typeof auditEntry & { newStatus: string }).newStatus = 'approved';
  } else if (action === 'finalize') {
    if (record.status !== 'approved') {
      return NextResponse.json({ success: false, error: 'Only approved payrolls can be finalized' }, { status: 400 });
    }
    record.status = 'finalized';
    record.finalizedBy = user.userId as never;
    record.finalizedAt = new Date();
    (auditEntry as typeof auditEntry & { newStatus: string }).newStatus = 'finalized';
  } else if (action === 'add_adjustment') {
    if (record.status === 'finalized') {
      return NextResponse.json(
        { success: false, error: 'Cannot modify a finalized payroll. Create a correction instead.' },
        { status: 400 }
      );
    }
    if (!adjustment?.type || adjustment?.amount === undefined || !adjustment?.description) {
      return NextResponse.json(
        { success: false, error: 'adjustment.type, amount, and description are required' },
        { status: 400 }
      );
    }

    record.adjustments.push({
      type: adjustment.type,
      description: adjustment.description,
      amount: adjustment.amount,
      addedBy: user.userId as never,
      addedAt: new Date(),
    } as never);

    // Recalculate totals
    const bonuses = record.adjustments
      .filter((a: { type: string; amount: number }) => a.type === 'bonus' || (a.type === 'adjustment' && a.amount > 0))
      .reduce((s: number, a: { amount: number }) => s + Math.abs(a.amount), 0);
    const extraDeductions = record.adjustments
      .filter((a: { type: string; amount: number }) => a.type === 'deduction' || (a.type === 'adjustment' && a.amount < 0))
      .reduce((s: number, a: { amount: number }) => s + Math.abs(a.amount), 0);

    record.totalBonuses = bonuses;
    record.finalSalary = Math.max(
      0,
      record.baseMonthlySalary +
        record.totalBonuses -
        record.totalDeductions -
        extraDeductions
    );

    auditEntry.action = `add_adjustment: ${adjustment.type} ${adjustment.amount > 0 ? '+' : ''}${adjustment.amount}`;
  } else if (action === 'correct') {
    // Admin correction on finalized payroll — requires a note
    if (!note?.trim()) {
      return NextResponse.json(
        { success: false, error: 'A note is required for corrections to finalized payroll' },
        { status: 400 }
      );
    }
    // Allow editing even if finalized (audit trail preserved)
  } else {
    return NextResponse.json({ success: false, error: 'Invalid action' }, { status: 400 });
  }

  record.auditTrail.push(auditEntry as never);
  await record.save();

  return NextResponse.json({ success: true, record });
}
