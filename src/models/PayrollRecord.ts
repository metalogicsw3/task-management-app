import mongoose from 'mongoose';

export type PayrollStatus = 'draft' | 'approved' | 'finalized';

export interface IPayrollAdjustment {
  type: 'bonus' | 'deduction' | 'adjustment';
  description: string;
  amount: number; // positive = add, negative = subtract
  addedBy: mongoose.Types.ObjectId; // ref: User (admin)
  addedAt: Date;
}

export interface IPayrollAuditEntry {
  action: string;
  performedBy: mongoose.Types.ObjectId;
  performedAt: Date;
  note: string;
  previousStatus?: string;
  newStatus?: string;
}

export interface IPayrollRecord {
  _id: string;
  userId: mongoose.Types.ObjectId; // ref: User
  year: number;
  month: number; // 1–12
  /**
   * Salary at the time payroll was generated (snapshot for auditability).
   */
  baseMonthlySalary: number;
  dailyRate: number; // baseMonthlySalary / 22
  hourlyRate: number; // baseMonthlySalary / 176
  halfDayRate: number; // baseMonthlySalary / 44

  // --- Attendance summary ---
  totalWorkingDays: number; // from office settings
  daysPresent: number;
  daysAbsent: number;
  approvedLeaves: number;
  lateArrivals: number;
  gracePeriodUsed: number;
  totalHoursWorked: number;
  earlyDepartures: number;
  unauthorizedAbsences: number;

  // --- Deductions ---
  hourlyDeductions: number; // PKR total for 1-hour deductions
  halfDayDeductions: number;
  fullDayDeductions: number;
  unauthorizedAbsenceDeductions: number;
  /**
   * Days of monthly leave allowance used to absorb deductions.
   */
  leaveAllowanceUsed: number;

  // --- Adjustments ---
  adjustments: IPayrollAdjustment[];

  // --- Finals ---
  totalDeductions: number;
  totalBonuses: number;
  finalSalary: number; // base + bonuses - deductions

  status: PayrollStatus;
  auditTrail: IPayrollAuditEntry[];

  approvedBy: mongoose.Types.ObjectId | null;
  approvedAt: Date | null;
  finalizedBy: mongoose.Types.ObjectId | null;
  finalizedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const adjustmentSchema = new mongoose.Schema(
  {
    type: { type: String, enum: ['bonus', 'deduction', 'adjustment'], required: true },
    description: { type: String, required: true, trim: true },
    amount: { type: Number, required: true },
    addedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    addedAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const auditEntrySchema = new mongoose.Schema(
  {
    action: { type: String, required: true },
    performedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    performedAt: { type: Date, default: Date.now },
    note: { type: String, default: '' },
    previousStatus: { type: String },
    newStatus: { type: String },
  },
  { _id: false }
);

const payrollRecordSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    year: { type: Number, required: true },
    month: { type: Number, required: true, min: 1, max: 12 },
    baseMonthlySalary: { type: Number, required: true },
    dailyRate: { type: Number, required: true },
    hourlyRate: { type: Number, required: true },
    halfDayRate: { type: Number, required: true },

    totalWorkingDays: { type: Number, default: 22 },
    daysPresent: { type: Number, default: 0 },
    daysAbsent: { type: Number, default: 0 },
    approvedLeaves: { type: Number, default: 0 },
    lateArrivals: { type: Number, default: 0 },
    gracePeriodUsed: { type: Number, default: 0 },
    totalHoursWorked: { type: Number, default: 0 },
    earlyDepartures: { type: Number, default: 0 },
    unauthorizedAbsences: { type: Number, default: 0 },

    hourlyDeductions: { type: Number, default: 0 },
    halfDayDeductions: { type: Number, default: 0 },
    fullDayDeductions: { type: Number, default: 0 },
    unauthorizedAbsenceDeductions: { type: Number, default: 0 },
    leaveAllowanceUsed: { type: Number, default: 0 },

    adjustments: { type: [adjustmentSchema], default: [] },

    totalDeductions: { type: Number, default: 0 },
    totalBonuses: { type: Number, default: 0 },
    finalSalary: { type: Number, default: 0 },

    status: {
      type: String,
      enum: ['draft', 'approved', 'finalized'],
      default: 'draft',
    },
    auditTrail: { type: [auditEntrySchema], default: [] },

    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    approvedAt: { type: Date, default: null },
    finalizedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    finalizedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

// One payroll per employee per month
payrollRecordSchema.index({ userId: 1, year: 1, month: 1 }, { unique: true });
payrollRecordSchema.index({ status: 1 });
payrollRecordSchema.index({ year: 1, month: 1 });

const PayrollRecord =
  mongoose.models.PayrollRecord ||
  mongoose.model<IPayrollRecord>('PayrollRecord', payrollRecordSchema);

export default PayrollRecord;
