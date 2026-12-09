import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import User from '@/models/User';
import crypto from 'crypto';

/**
 * POST /api/auth/forgot-password
 * Body: { usernameOrEmail }
 *
 * Generates a 6-digit reset code valid for 30 minutes and stores a hashed
 * version in the DB. Returns the plain code directly — this is an internal
 * team tool with no external email service, so the admin relays the code
 * to the user (or the user sees it on the same screen).
 *
 * We deliberately do NOT confirm whether the account exists to avoid
 * user-enumeration, but we do return the code when found so the flow works
 * without email infrastructure.
 */
export async function POST(request: NextRequest) {
  try {
    await dbConnect();

    const { usernameOrEmail } = await request.json();
    if (!usernameOrEmail?.trim()) {
      return NextResponse.json(
        { success: false, error: 'Please enter your username or email.' },
        { status: 400 }
      );
    }

    const user = await User.findOne({
      $or: [
        { username: usernameOrEmail.trim() },
        { email:    usernameOrEmail.trim().toLowerCase() },
      ],
    });

    if (!user) {
      // Don't reveal whether the account exists
      return NextResponse.json({
        success: true,
        message: 'If that account exists, a reset code has been generated.',
        // No code returned — account not found
      });
    }

    // Generate a 6-digit numeric code
    const plainCode  = String(Math.floor(100000 + Math.random() * 900000));
    // Store a SHA-256 hash so the plain code is never persisted
    const hashedCode = crypto.createHash('sha256').update(plainCode).digest('hex');
    const expires    = new Date(Date.now() + 30 * 60 * 1000); // 30 minutes

    await User.findByIdAndUpdate(user._id, {
      $set: {
        passwordResetToken:   hashedCode,
        passwordResetExpires: expires,
      },
    });

    return NextResponse.json({
      success: true,
      // Return the code directly — the UI shows it so the user can proceed
      // immediately without email. In a future deployment with SMTP this
      // would be sent by email instead and omitted from the response.
      resetCode: plainCode,
      expiresInMinutes: 30,
      username: user.username,
    });
  } catch (error) {
    console.error('forgot-password error:', error);
    return NextResponse.json(
      { success: false, error: 'Internal server error.' },
      { status: 500 }
    );
  }
}
