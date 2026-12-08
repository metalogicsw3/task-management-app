import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import EmployeeProfile from '@/models/EmployeeProfile';
import { verifyAuth } from '@/lib/auth';

type Params = Promise<{ id: string }>;

/** POST /api/employees/[id]/warnings — Admin issues a warning */
export async function POST(request: NextRequest, { params }: { params: Params }) {
  const user = await verifyAuth(request);
  if (!user) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  if (user.role !== 'admin') {
    return NextResponse.json({ success: false, error: 'Admin access required' }, { status: 403 });
  }

  const { id } = await params;
  await dbConnect();

  const { reason, date } = await request.json();
  if (!reason) {
    return NextResponse.json({ success: false, error: 'reason is required' }, { status: 400 });
  }

  const profile = await EmployeeProfile.findByIdAndUpdate(
    id,
    {
      $push: {
        warnings: {
          date: date ? new Date(date) : new Date(),
          reason,
          issuedBy: user.userId,
        },
      },
    },
    { new: true }
  ).populate('userId', 'username email');

  if (!profile) {
    return NextResponse.json({ success: false, error: 'Employee not found' }, { status: 404 });
  }

  return NextResponse.json({ success: true, employee: profile });
}
