import mongoose from 'mongoose';

export interface IOfficeSettings {
  _id: string;
  timezone: string;
  workingDays: number[]; // 0=Sun, 1=Mon ... 6=Sat
  officeStartTime: string; // "HH:MM" 24h
  officeEndTime: string; // "HH:MM" 24h
  gracePeriodMinutes: number;
  monthlyWorkingDays: number; // for salary calc denominator
  dailyWorkingHours: number;
  monthlyPaidLeaveAllowance: number; // days per employee per month
  lateAllowancePerMonth: number; // how many lates before deductions kick in
  /**
   * When false (default): any late arrival (after grace period) counts toward allowance.
   * When true: only arrivals between 11:16-11:30 count toward the free allowance;
   * arrivals after 11:30 always trigger deductions immediately.
   */
  lateAllowanceScope: 'all_lates' | 'early_lates_only';
  /**
   * When true: remaining monthly leave allowance can absorb full-day absence penalties.
   * When false: only half-day penalties are eligible.
   */
  allowFullDayLeaveAbsorption: boolean;
  approvedIPs: string[]; // office IP addresses allowed for attendance marking
  /** Public IP last reported by the trusted office computer (auto-updated). */
  officeDeviceIp: string | null;
  officeDeviceLastSeenAt: Date | null;
  officeDeviceRegisteredAt: Date | null;
  /** SHA-256 of the office computer's secret token. Never returned by default. */
  officeDeviceTokenHash: string | null;
  leaveAdvanceNoticeDays: number; // minimum days in advance for leave requests
  createdAt: Date;
  updatedAt: Date;
}

const officeSettingsSchema = new mongoose.Schema(
  {
    timezone: { type: String, default: 'Asia/Karachi' },
    workingDays: {
      type: [Number],
      default: [1, 2, 3, 4, 5], // Mon–Fri
    },
    officeStartTime: { type: String, default: '11:00' },
    officeEndTime: { type: String, default: '20:00' },
    gracePeriodMinutes: { type: Number, default: 15 },
    monthlyWorkingDays: { type: Number, default: 22 },
    dailyWorkingHours: { type: Number, default: 8 },
    monthlyPaidLeaveAllowance: { type: Number, default: 1 },
    lateAllowancePerMonth: { type: Number, default: 2 },
    lateAllowanceScope: {
      type: String,
      enum: ['all_lates', 'early_lates_only'],
      default: 'all_lates',
    },
    allowFullDayLeaveAbsorption: { type: Boolean, default: false },
    approvedIPs: {
      type: [String],
      default: ['39.46.112.198', '147.90.99.134'],
    },
    leaveAdvanceNoticeDays: { type: Number, default: 7 },
    officeDeviceIp: { type: String, default: null },
    officeDeviceLastSeenAt: { type: Date, default: null },
    officeDeviceRegisteredAt: { type: Date, default: null },
    officeDeviceTokenHash: { type: String, default: null, select: false },
  },
  { timestamps: true }
);

// Singleton pattern — only one settings document should exist.
const OfficeSettings =
  mongoose.models.OfficeSettings ||
  mongoose.model<IOfficeSettings>('OfficeSettings', officeSettingsSchema);

export default OfficeSettings;
