import mongoose from 'mongoose';

export type LeaveType = 'monthly_allowance' | 'unpaid' | 'other';
export type LeaveStatus = 'pending' | 'approved' | 'rejected';
export type LeaveDuration = 'full_day' | 'half_day';

export interface ILeaveRequest {
  _id: string;
  userId: mongoose.Types.ObjectId; // ref: User
  leaveType: LeaveType;
  duration: LeaveDuration;
  startDate: Date;
  endDate: Date;
  /**
   * Specific days covered (pre-computed from startDate→endDate minus weekends).
   */
  workingDaysCovered: number;
  reason: string;
  status: LeaveStatus;
  adminNote: string | null;
  reviewedBy: mongoose.Types.ObjectId | null; // ref: User (admin)
  reviewedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const leaveRequestSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    leaveType: {
      type: String,
      enum: ['monthly_allowance', 'unpaid', 'other'],
      default: 'monthly_allowance',
    },
    duration: {
      type: String,
      enum: ['full_day', 'half_day'],
      default: 'full_day',
    },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    workingDaysCovered: { type: Number, default: 1 },
    reason: { type: String, required: true, trim: true },
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected'],
      default: 'pending',
    },
    adminNote: { type: String, default: null, trim: true },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reviewedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

leaveRequestSchema.index({ userId: 1, status: 1 });
leaveRequestSchema.index({ startDate: 1, endDate: 1 });
leaveRequestSchema.index({ status: 1 });

const LeaveRequest =
  mongoose.models.LeaveRequest ||
  mongoose.model<ILeaveRequest>('LeaveRequest', leaveRequestSchema);

export default LeaveRequest;
