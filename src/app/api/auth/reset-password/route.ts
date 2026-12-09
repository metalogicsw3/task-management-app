import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import User from '@/models/User';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';

/**
 * POST /api/auth/reset-password
 * Body: { usernameOrEmail, resetCode, newPassword }
 *
 * Verifies the reset code (hashed comparison), checks expiry,
 * then sets the new password and clears the token.
 */
export async function POST(request: NextRequest) {
  try {
    await dbConnect();

    const { usernameOrEmail, resetCode, newPassword } = await request.json();

    if (!usernameOrEmail?.trim() || !resetCode?.trim() || !newPassword?.trim()) {
      return NextResponse.json(
        { success: false, error: 'Username/email, reset code, and new password are required.' },
        { status: 400 }
      );
    }

    if (newPassword.length < 6) {
      return NextResponse.json(
        { success: false, error: 'Password must be at least 6 characters.' },
        { status: 400 }
      );
    }

    const user = await User.findOne({
      $or: [
        { username: usernameOrEmail.trim() },
        { email:    usernameOrEmail.trim().toLowerCase() },
      ],
    });

    if (!user || !user.passwordResetToken || !user.passwordResetExpires) {
      return NextResponse.json(
        { success: false, error: 'Invalid or expired reset code.' },
        { status: 400 }
      );
    }

    // Check expiry
    if (new Date() > user.passwordResetExpires) {
      await User.findByIdAndUpdate(user._id, {
        $set: { passwordResetToken: null, passwordResetExpires: null },
      });
      return NextResponse.json(
        { success: false, error: 'Reset code has expired. Please request a new one.' },
        { status: 400 }
      );
    }

    // Compare hashed code
    const hashedInput = crypto.createHash('sha256').update(resetCode.trim()).digest('hex');
    if (hashedInput !== user.passwordResetToken) {
      return NextResponse.json(
        { success: false, error: 'Incorrect reset code.' },
        { status: 400 }
      );
    }

    // All good — set new password and clear token
    const hashed = await bcrypt.hash(newPassword, 10);
    await User.findByIdAndUpdate(user._id, {
      $set: {
        password:             hashed,
        passwordResetToken:   null,
        passwordResetExpires: null,
      },
    });

    return NextResponse.json({ success: true, message: 'Password reset successfully. You can now sign in.' });
  } catch (error) {
    console.error('reset-password error:', error);
    return NextResponse.json(
      { success: false, error: 'Internal server error.' },
      { status: 500 }
    );
  }
}
