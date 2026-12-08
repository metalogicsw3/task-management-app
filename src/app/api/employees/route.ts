import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import EmployeeProfile from '@/models/EmployeeProfile';
import User from '@/models/User';
import { verifyAuth } from '@/lib/auth';

/** GET /api/employees — Admin gets all; employee gets own profile */
export async function GET(request: NextRequest) {
  const user = await verifyAuth(request);
  if (!user) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  await dbConnect();

  if (user.role === 'admin') {
    const profiles = await EmployeeProfile.find()
      .populate('userId', 'username email role')
      .sort({ createdAt: -1 });
    return NextResponse.json({ success: true, employees: profiles });
  }

  // Non-admin: return own profile only
  const profile = await EmployeeProfile.findOne({ userId: user.userId }).populate(
    'userId',
    'username email'
  );
  if (!profile) {
    return NextResponse.json({ success: false, error: 'Employee profile not found' }, { status: 404 });
  }
  return NextResponse.json({ success: true, employee: profile });
}

/** POST /api/employees — Admin creates employee profile */
export async function POST(request: NextRequest) {
  const user = await verifyAuth(request);
  if (!user) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }
  if (user.role !== 'admin') {
    return NextResponse.json({ success: false, error: 'Admin access required' }, { status: 403 });
  }

  await dbConnect();
  const body = await request.json();
  const { userId, monthlySalary, designation, department, joiningDate } = body;

  if (!userId || monthlySalary === undefined) {
    return NextResponse.json(
      { success: false, error: 'userId and monthlySalary are required' },
      { status: 400 }
    );
  }

  // Verify user exists
  const targetUser = await User.findById(userId);
  if (!targetUser) {
    return NextResponse.json({ success: false, error: 'User not found' }, { status: 404 });
  }

  // Check for existing profile
  const existing = await EmployeeProfile.findOne({ userId });
  if (existing) {
    return NextResponse.json(
      { success: false, error: 'Employee profile already exists for this user' },
      { status: 409 }
    );
  }

  // Generate employee ID
  const count = await EmployeeProfile.countDocuments();
  const employeeId = `EMP-${String(count + 1).padStart(3, '0')}`;

  const profile = await EmployeeProfile.create({
    userId,
    employeeId,
    monthlySalary,
    designation: designation || '',
    department: department || '',
    joiningDate: joiningDate ? new Date(joiningDate) : new Date(),
    isActive: true,
  });

  const populated = await profile.populate('userId', 'username email role');
  return NextResponse.json({ success: true, employee: populated }, { status: 201 });
}
