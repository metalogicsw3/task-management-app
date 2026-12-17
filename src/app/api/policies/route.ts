import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import Policy from '@/models/Policy';
import { verifyAuth } from '@/lib/auth';

/** GET /api/policies — all authenticated users can read */
export async function GET(request: NextRequest) {
  const user = await verifyAuth(request);
  if (!user) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });

  await dbConnect();

  const { searchParams } = new URL(request.url);
  const category = searchParams.get('category');
  const search   = searchParams.get('search');

  const filter: Record<string, unknown> = {};

  // Non-admins only see active policies
  if (user.role !== 'admin') filter.isActive = true;

  if (category) filter.category = category;

  if (search) {
    filter.$or = [
      { title:    { $regex: search, $options: 'i' } },
      { content:  { $regex: search, $options: 'i' } },
      { category: { $regex: search, $options: 'i' } },
    ];
  }

  const policies = await Policy.find(filter)
    .sort({ category: 1, effectiveDate: -1 })
    .populate('createdBy', 'username')
    .populate('updatedBy', 'username');

  return NextResponse.json({ success: true, policies });
}

/** POST /api/policies — admin only */
export async function POST(request: NextRequest) {
  const user = await verifyAuth(request);
  if (!user) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  if (user.role !== 'admin') {
    return NextResponse.json({ success: false, error: 'Admin access required' }, { status: 403 });
  }

  await dbConnect();

  const { title, category, content, isActive, effectiveDate, version } = await request.json();

  if (!title?.trim() || !content?.trim()) {
    return NextResponse.json(
      { success: false, error: 'Title and content are required.' },
      { status: 400 }
    );
  }

  const policy = await Policy.create({
    title:         title.trim(),
    category:      category?.trim() || 'General',
    content:       content.trim(),
    isActive:      isActive ?? true,
    effectiveDate: effectiveDate ? new Date(effectiveDate) : new Date(),
    version:       version?.trim() || '1.0',
    createdBy:     user.userId,
    updatedBy:     null,
  });

  const populated = await policy.populate('createdBy', 'username');
  return NextResponse.json({ success: true, policy: populated }, { status: 201 });
}
