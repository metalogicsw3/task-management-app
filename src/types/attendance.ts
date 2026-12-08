export type AttendanceStatus =
  | 'present'
  | 'late'
  | 'absent'
  | 'on_leave'
  | 'half_day'
  | 'holiday'
  | 'weekend';

export type DeductionType = 'none' | 'hourly' | 'half_day' | 'full_day';
export type PayrollStatus = 'draft' | 'approved' | 'finalized';
export type LeaveStatus = 'pending' | 'approved' | 'rejected';
export type LeaveType = 'monthly_allowance' | 'unpaid' | 'other';

export interface AttendanceRecord {
  _id: string;
  userId: { _id: string; username: string; email: string } | string;
  date: string;
  checkInTime: string | null;
  checkOutTime: string | null;
  status: AttendanceStatus;
  isLate: boolean;
  monthlyLateCount: number;
  deductionType: DeductionType;
  deductionAmount: number;
  leaveAbsorbed: boolean;
  totalMinutesWorked: number | null;
  isEarlyDeparture: boolean;
  adminCorrectionNote: string | null;
  checkInIp: string | null;
  checkOutIp: string | null;
  checkInDevice: string | null;
  checkOutDevice: string | null;
  isUnauthorizedAbsence: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface LeaveRequest {
  _id: string;
  userId: { _id: string; username: string; email: string } | string;
  leaveType: LeaveType;
  duration: 'full_day' | 'half_day';
  startDate: string;
  endDate: string;
  workingDaysCovered: number;
  reason: string;
  status: LeaveStatus;
  adminNote: string | null;
  reviewedBy: { _id: string; username: string } | null;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface EmployeeProfile {
  _id: string;
  userId: { _id: string; username: string; email: string; role: string } | string;
  employeeId: string;
  monthlySalary: number;
  designation: string;
  department: string;
  joiningDate: string;
  isActive: boolean;
  warnings: Array<{
    _id: string;
    date: string;
    reason: string;
    issuedBy: string;
  }>;
  createdAt: string;
  updatedAt: string;
}

export interface PayrollAdjustment {
  _id: string;
  type: 'bonus' | 'deduction' | 'adjustment';
  description: string;
  amount: number;
  addedBy: string;
  addedAt: string;
}

export interface PayrollRecord {
  _id: string;
  userId: { _id: string; username: string; email: string } | string;
  year: number;
  month: number;
  baseMonthlySalary: number;
  dailyRate: number;
  hourlyRate: number;
  halfDayRate: number;
  totalWorkingDays: number;
  daysPresent: number;
  daysAbsent: number;
  approvedLeaves: number;
  lateArrivals: number;
  gracePeriodUsed: number;
  totalHoursWorked: number;
  earlyDepartures: number;
  unauthorizedAbsences: number;
  hourlyDeductions: number;
  halfDayDeductions: number;
  fullDayDeductions: number;
  unauthorizedAbsenceDeductions: number;
  leaveAllowanceUsed: number;
  adjustments: PayrollAdjustment[];
  totalDeductions: number;
  totalBonuses: number;
  finalSalary: number;
  status: PayrollStatus;
  auditTrail: Array<{
    action: string;
    performedBy: string;
    performedAt: string;
    note: string;
    previousStatus?: string;
    newStatus?: string;
  }>;
  approvedBy: { _id: string; username: string } | null;
  approvedAt: string | null;
  finalizedBy: { _id: string; username: string } | null;
  finalizedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface OfficeSettings {
  _id: string;
  timezone: string;
  workingDays: number[];
  officeStartTime: string;
  officeEndTime: string;
  gracePeriodMinutes: number;
  monthlyWorkingDays: number;
  dailyWorkingHours: number;
  monthlyPaidLeaveAllowance: number;
  lateAllowancePerMonth: number;
  lateAllowanceScope: 'all_lates' | 'early_lates_only';
  allowFullDayLeaveAbsorption: boolean;
  approvedIPs: string[];
  leaveAdvanceNoticeDays: number;
}
