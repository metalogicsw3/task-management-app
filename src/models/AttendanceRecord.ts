import mongoose from 'mongoose';

export type AttendanceStatus =
  | 'present'
  | 'late'
  | 'absent'
  | 'on_leave'
  | 'half_day'
  | 'holiday'
  | 'weekend';

export type DeductionType = 'none' | 'hourly' | 'half_day' | 'full_day';

export interface IAttendanceRecord {
  _id: string;
  userId: mongoose.Types.ObjectId; // ref: User
  date: Date; // YYYY-MM-DD in UTC midnight
  /**
   * Check-in timestamp — always set by the server.
   * Stored in UTC; display in Asia/Karachi.
   */
  checkInTime: Date | null;
  checkOutTime: Date | null;
  status: AttendanceStatus;
  /**
   * Whether the employee arrived after the grace period.
   */
  isLate: boolean;
  /**
   * Which sequential late this was for the employee in the calendar month
   * (1-indexed). 0 when isLate is false.
   */
  monthlyLateCount: number;
  /**
   * Deduction type calculated from the late arrival rules at check-in time.
   * Recalculated on manual corrections.
   */
  deductionType: DeductionType;
  /**
   * PKR amount deducted for this record (calculated from salary at time of
   * payroll generation, stored here for audit trail on correction).
   */
  deductionAmount: number;
  /**
   * Whether the monthly leave allowance was used to absorb a deduction.
   */
  leaveAbsorbed: boolean;
  /**
   * Total minutes worked (checkout - checkin), set when checking out.
   */
  totalMinutesWorked: number | null;
  /**
   * Whether the employee left before scheduled end time.
   */
  isEarlyDeparture: boolean;
  /**
   * Reason required for any admin manual edit.
   */
  adminCorrectionNote: string | null;
  /**
   * IP address used for check-in.
   */
  checkInIp: string | null;
  checkOutIp: string | null;
  /**
   * User-Agent string from the request.
   */
  checkInDevice: string | null;
  checkOutDevice: string | null;
  /**
   * Whether this was an unauthorized absence (no leave request approved).
   */
  isUnauthorizedAbsence: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const attendanceRecordSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    date: { type: Date, required: true }, // stored as midnight UTC for the local date
    checkInTime: { type: Date, default: null },
    checkOutTime: { type: Date, default: null },
    status: {
      type: String,
      enum: ['present', 'late', 'absent', 'on_leave', 'half_day', 'holiday', 'weekend'],
      required: true,
    },
    isLate: { type: Boolean, default: false },
    monthlyLateCount: { type: Number, default: 0 },
    deductionType: {
      type: String,
      enum: ['none', 'hourly', 'half_day', 'full_day'],
      default: 'none',
    },
    deductionAmount: { type: Number, default: 0 },
    leaveAbsorbed: { type: Boolean, default: false },
    totalMinutesWorked: { type: Number, default: null },
    isEarlyDeparture: { type: Boolean, default: false },
    adminCorrectionNote: { type: String, default: null, trim: true },
    checkInIp: { type: String, default: null },
    checkOutIp: { type: String, default: null },
    checkInDevice: { type: String, default: null },
    checkOutDevice: { type: String, default: null },
    isUnauthorizedAbsence: { type: Boolean, default: false },
  },
  { timestamps: true }
);

// Composite unique: one record per employee per calendar day
attendanceRecordSchema.index({ userId: 1, date: 1 }, { unique: true });
attendanceRecordSchema.index({ date: 1, status: 1 });
attendanceRecordSchema.index({ userId: 1, status: 1 });

const AttendanceRecord =
  mongoose.models.AttendanceRecord ||
  mongoose.model<IAttendanceRecord>('AttendanceRecord', attendanceRecordSchema);

export default AttendanceRecord;
