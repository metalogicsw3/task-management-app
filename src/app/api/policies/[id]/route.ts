import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import Policy from '@/models/Policy';
import { verifyAuth } from '@/lib/auth';

type Params = Promise<{ id: string }>;

/** GET /api/policies/[id] */
export async function GET(request: NextRequest, { params }: { params: Params }) {
  const user = await verifyAuth(request);
  if (!user) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });

  const { id } = await params;
  await dbConnect();

  const policy = await Policy.findById(id)
    .populate('createdBy', 'username')
    .populate('updatedBy', 'username');

  if (!policy) return NextResponse.json({ success: false, error: 'Not found' }, { status: 404 });

  // Non-admins cannot read inactive policies
  if (!policy.isActive && user.role !== 'admin') {
    return NextResponse.json({ success: false, error: 'Not found' }, { status: 404 });
  }

  return NextResponse.json({ success: true, policy });
}

/** PUT /api/policies/[id] — admin only */
export async function PUT(request: NextRequest, { params }: { params: Params }) {
  const user = await verifyAuth(request);
  if (!user) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  if (user.role !== 'admin') {
    return NextResponse.json({ success: false, error: 'Admin access required' }, { status: 403 });
  }

  const { id } = await params;
  await dbConnect();

  const body = await request.json();
  const { title, category, content, isActive, effectiveDate, version } = body;

  if (!title?.trim() || !content?.trim()) {
    return NextResponse.json(
      { success: false, error: 'Title and content are required.' },
      { status: 400 }
    );
  }

  const policy = await Policy.findByIdAndUpdate(
    id,
    {
      $set: {
        title:         title.trim(),
        category:      category?.trim() || 'General',
        content:       content.trim(),
        isActive:      isActive ?? true,
        effectiveDate: effectiveDate ? new Date(effectiveDate) : undefined,
        version:       version?.trim() || '1.0',
        updatedBy:     user.userId,
      },
    },
    { new: true }
  )
    .populate('createdBy', 'username')
    .populate('updatedBy', 'username');

  if (!policy) return NextResponse.json({ success: false, error: 'Not found' }, { status: 404 });

  return NextResponse.json({ success: true, policy });
}

/** DELETE /api/policies/[id] — admin only */
export async function DELETE(request: NextRequest, { params }: { params: Params }) {
  const user = await verifyAuth(request);
  if (!user) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  if (user.role !== 'admin') {
    return NextResponse.json({ success: false, error: 'Admin access required' }, { status: 403 });
  }

  const { id } = await params;
  await dbConnect();

  const policy = await Policy.findByIdAndDelete(id);
  if (!policy) return NextResponse.json({ success: false, error: 'Not found' }, { status: 404 });

  return NextResponse.json({ success: true });
}
