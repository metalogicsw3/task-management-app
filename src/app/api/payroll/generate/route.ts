import { computeSalaryRates } from '@/lib/attendance';
import { verifyAuth } from '@/lib/auth';
import dbConnect from '@/lib/mongodb';
import AttendanceRecord from '@/models/AttendanceRecord';
import EmployeeProfile from '@/models/EmployeeProfile';
import OfficeSettings from '@/models/OfficeSettings';
import PayrollRecord from '@/models/PayrollRecord';
import { NextRequest, NextResponse } from 'next/server';

/**
 * POST /api/payroll/generate
 * Admin generates a draft payroll for a given month.
 * Body: { year, month, userId? } — if userId omitted, generates for all active employees.
 */
export async function POST(request: NextRequest) {
  const user = await verifyAuth(request);
  if (!user) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  if (user.role !== 'admin') {
    return NextResponse.json({ success: false, error: 'Admin access required' }, { status: 403 });
  }

  await dbConnect();

  const body = await request.json();
  const { year, month, userId: targetUserId } = body;

  if (!year || !month) {
    return NextResponse.json({ success: false, error: 'year and month are required' }, { status: 400 });
  }

  let settings = await OfficeSettings.findOne();
  if (!settings) settings = await OfficeSettings.create({});

  // Month boundaries (calendar month in PKT)
  const monthStart = new Date(year, month - 1, 1);
  const monthEnd = new Date(year, month, 0, 23, 59, 59);

  // Get employees to process
  const employeeFilter: Record<string, unknown> = { isActive: true };
  if (targetUserId) employeeFilter.userId = targetUserId;
  const employees = await EmployeeProfile.find(employeeFilter);

  const results = [];
  const errors = [];

  for (const emp of employees) {
    try {
      // Check if already finalized — don't re-generate
      const existing = await PayrollRecord.findOne({
        userId: emp.userId,
        year,
        month,
      });
      if (existing?.status === 'finalized') {
        errors.push({ userId: emp.userId, error: 'Payroll already finalized for this month' });
        continue;
      }

      // Pull attendance records
      const attendance = await AttendanceRecord.find({
        userId: emp.userId,
        date: { $gte: monthStart, $lte: monthEnd },
      });

      const rates = computeSalaryRates(emp.monthlySalary);

      // Aggregate stats
      let daysPresent = 0;
      let daysAbsent = 0;
      let approvedLeaves = 0;
      let lateArrivals = 0;
      const gracePeriodUsed = 0;
      let totalMinutesWorked = 0;
      let earlyDepartures = 0;
      let unauthorizedAbsences = 0;
      let hourlyDeductionTotal = 0;
      let halfDayDeductionTotal = 0;
      let fullDayDeductionTotal = 0;
      let leaveAllowanceUsed = 0;

      for (const rec of attendance) {
        if (rec.status === 'present' || rec.status === 'late') {
          daysPresent++;
        } else if (rec.status === 'absent') {
          daysAbsent++;
          if (rec.isUnauthorizedAbsence) unauthorizedAbsences++;
        } else if (rec.status === 'on_leave') {
          approvedLeaves++;
        }

        if (rec.isLate) lateArrivals++;
        if (rec.status === 'present' && !rec.isLate) {
          // Check if grace period was used (checkIn > start but <= start+grace)
          // We store this via the record classification implicitly
        }
        if (rec.leaveAbsorbed) leaveAllowanceUsed++;
        if (rec.totalMinutesWorked) totalMinutesWorked += rec.totalMinutesWorked;
        if (rec.isEarlyDeparture) earlyDepartures++;

        if (rec.deductionType === 'hourly') hourlyDeductionTotal += rates.hourlyRate;
        else if (rec.deductionType === 'half_day') halfDayDeductionTotal += rates.halfDayRate;
        else if (rec.deductionType === 'full_day') fullDayDeductionTotal += rates.dailyRate;
      }

      // Unauthorized absence deductions (full day each)
      const unauthorizedAbsenceDeductions = unauthorizedAbsences * rates.dailyRate;

      const totalDeductions =
        hourlyDeductionTotal +
        halfDayDeductionTotal +
        fullDayDeductionTotal +
        unauthorizedAbsenceDeductions;

      const finalSalary = Math.max(0, emp.monthlySalary - totalDeductions);

      const payrollData = {
        userId: emp.userId,
        year,
        month,
        baseMonthlySalary: emp.monthlySalary,
        dailyRate: rates.dailyRate,
        hourlyRate: rates.hourlyRate,
        halfDayRate: rates.halfDayRate,
        totalWorkingDays: settings.monthlyWorkingDays,
        daysPresent,
        daysAbsent,
        approvedLeaves,
        lateArrivals,
        gracePeriodUsed,
        totalHoursWorked: Math.round(totalMinutesWorked / 60 * 100) / 100,
        earlyDepartures,
        unauthorizedAbsences,
        hourlyDeductions: hourlyDeductionTotal,
        halfDayDeductions: halfDayDeductionTotal,
        fullDayDeductions: fullDayDeductionTotal,
        unauthorizedAbsenceDeductions,
        leaveAllowanceUsed,
        totalDeductions,
        totalBonuses: 0,
        finalSalary,
        status: 'draft' as const,
      };

      const auditEntry = {
        action: 'generated',
        performedBy: user.userId,
        performedAt: new Date(),
        note: `Draft payroll generated for ${year}-${String(month).padStart(2, '0')}`,
        newStatus: 'draft',
      };

      let record;
      if (existing) {
        // Re-generate existing draft/approved
        Object.assign(existing, payrollData);
        existing.auditTrail.push(auditEntry as never);
        record = await existing.save();
      } else {
        record = await PayrollRecord.create({
          ...payrollData,
          auditTrail: [auditEntry],
        });
      }

      results.push(record);
    } catch (err) {
      errors.push({ userId: emp.userId, error: String(err) });
    }
  }

  return NextResponse.json({
    success: true,
    generated: results.length,
    errors,
    records: results,
  });
}
