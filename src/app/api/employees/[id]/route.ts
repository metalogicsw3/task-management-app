import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import EmployeeProfile from '@/models/EmployeeProfile';
import { verifyAuth } from '@/lib/auth';

type Params = Promise<{ id: string }>;

/** GET /api/employees/[id] */
export async function GET(request: NextRequest, { params }: { params: Params }) {
  const user = await verifyAuth(request);
  if (!user) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });

  const { id } = await params;
  await dbConnect();

  const profile = await EmployeeProfile.findById(id).populate('userId', 'username email role');
  if (!profile) {
    return NextResponse.json({ success: false, error: 'Not found' }, { status: 404 });
  }

  // Non-admin can only view own profile
  if (user.role !== 'admin' && profile.userId?._id?.toString() !== user.userId) {
    return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
  }

  return NextResponse.json({ success: true, employee: profile });
}

/** PATCH /api/employees/[id] — Admin only */
export async function PATCH(request: NextRequest, { params }: { params: Params }) {
  const user = await verifyAuth(request);
  if (!user) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  if (user.role !== 'admin') {
    return NextResponse.json({ success: false, error: 'Admin access required' }, { status: 403 });
  }

  const { id } = await params;
  await dbConnect();

  const body = await request.json();
  const allowed = ['monthlySalary', 'designation', 'department', 'joiningDate', 'isActive'];
  const update: Record<string, unknown> = {};
  for (const key of allowed) {
    if (body[key] !== undefined) update[key] = body[key];
  }

  const profile = await EmployeeProfile.findByIdAndUpdate(
    id,
    { $set: update },
    { new: true }
  ).populate('userId', 'username email role');

  if (!profile) {
    return NextResponse.json({ success: false, error: 'Not found' }, { status: 404 });
  }

  return NextResponse.json({ success: true, employee: profile });
}
