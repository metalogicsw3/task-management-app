'use client';

import { userRefName } from '@/lib/user-ref';
import { PayrollRecord } from '@/types/attendance';
import { useCallback, useEffect, useState } from 'react';

interface Props {
  userId?: string;
  isAdmin?: boolean;
}

const PKR = (n: number) =>
  `Rs. ${n.toLocaleString('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

const STATUS_BADGES: Record<string, string> = {
  draft:     'bg-gray-100 text-gray-600 border-gray-200',
  approved:  'bg-blue-50 text-blue-700 border-blue-200',
  finalized: 'bg-green-50 text-green-700 border-green-200',
};

// ─────────────────────────────────────────────────────────────────────────────
// Employee live salary view
// ─────────────────────────────────────────────────────────────────────────────
interface LiveData {
  year: number;
  month: number;
  isCurrentMonth: boolean;
  daysElapsed: number;
  daysInMonth: number;
  salary: {
    baseMonthlySalary: number;
    dailyRate: number;
    hourlyRate: number;
    halfDayRate: number;
  };
  attendance: {
    totalWorkingDays: number;
    daysPresent: number;
    daysAbsent: number;
    approvedLeaves: number;
    lateArrivals: number;
    totalHoursWorked: number;
    earlyDepartures: number;
    unauthorizedAbsences: number;
    leaveAbsorbedCount: number;
    lateRows: Array<{
      date: string;
      checkInTime: string | null;
      deductionType: string;
      deductionAmount: number;
      leaveAbsorbed: boolean;
    }>;
  };
  leaves: {
    totalLeaveDaysTaken: number;
    paidLeaveDays: number;
    extraLeaveDays: number;
    leaveAllowanceTotal: number;
    leaveAllowanceRemaining: number;
  };
  deductions: {
    hourlyDeductions: number;
    halfDayDeductions: number;
    fullDayDeductions: number;
    lateDeductions: number;
    unauthorizedAbsenceDeductions: number;
    extraLeaveDeductions: number;
    totalDeductions: number;
  };
  estimatedSalary: number;
}

function LiveSalaryView({ userId }: { userId?: string }) {
  const now = new Date();
  const [year, setYear]   = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [data, setData]   = useState<LiveData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState<string | null>(null);

  const fetchLive = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ year: String(year), month: String(month) });
      if (userId) params.set('userId', userId);
      const res  = await fetch(`/api/payroll/live?${params}`);
      const json = await res.json();
      if (json.success) setData(json);
      else setError(json.error);
    } catch {
      setError('Could not load salary data.');
    } finally {
      setLoading(false);
    }
  }, [year, month, userId]);

  useEffect(() => { fetchLive(); }, [fetchLive]);

  // Auto-refresh every 60 s when viewing the current month
  useEffect(() => {
    const today = new Date();
    const isCurrentMonth = today.getFullYear() === year && today.getMonth() + 1 === month;
    if (!isCurrentMonth) return;
    const id = setInterval(fetchLive, 60_000);
    return () => clearInterval(id);
  }, [year, month, fetchLive]);

  return (
    <div className="bg-white border border-gray-200 rounded-xl p-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5">
        <div>
          <h2 className="text-base font-semibold text-gray-900">Monthly Salary</h2>
          <p className="text-xs text-gray-500 mt-0.5">Live — updates with every attendance record</p>
        </div>
        <div className="flex items-center gap-2">
          <select value={month} onChange={e => setMonth(Number(e.target.value))}
            className="border border-gray-300 rounded-lg px-2 py-1.5 text-sm text-[#1e2939] focus:outline-none">
            {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
          </select>
          <select value={year} onChange={e => setYear(Number(e.target.value))}
            className="border border-gray-300 rounded-lg px-2 py-1.5 text-sm text-[#1e2939] focus:outline-none">
            {[now.getFullYear() - 1, now.getFullYear()].map(y => <option key={y} value={y}>{y}</option>)}
          </select>
          <button onClick={fetchLive}
            className="p-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors" title="Refresh">
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
          </button>
        </div>
      </div>

      {error && <div className="mb-4 px-3 py-2 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">{error}</div>}

      {loading ? (
        <div className="text-center py-10 text-sm text-gray-400">Loading…</div>
      ) : !data ? null : (
        <div className="space-y-1">

          {/* Big estimated salary */}
          <div className="bg-gray-50 rounded-xl p-4 mb-4 flex items-center justify-between">
            <div>
              <div className="text-xs text-gray-500 mb-1">
                {data.isCurrentMonth
                  ? `Estimated salary · ${data.daysElapsed} of ${data.daysInMonth} days elapsed`
                  : `Final salary · ${MONTHS[data.month - 1]} ${data.year}`}
              </div>
              <div className="text-2xl font-bold text-gray-900">{PKR(data.estimatedSalary)}</div>
            </div>
            <div className="text-right">
              <div className="text-xs text-gray-500 mb-1">Base salary</div>
              <div className="text-sm font-semibold text-gray-700">{PKR(data.salary.baseMonthlySalary)}</div>
            </div>
          </div>

          {/* Attendance summary */}
          <SectionTitle>Attendance</SectionTitle>
          <Row label="Days Present"          value={`${data.attendance.daysPresent} days`} />
          <Row label="Days Absent"           value={`${data.attendance.daysAbsent} days`} />
          <Row label="Approved Leaves"       value={`${data.attendance.approvedLeaves} day${data.attendance.approvedLeaves !== 1 ? 's' : ''}`} />
          <Row label="Late Arrivals"         value={data.attendance.lateArrivals} />
          <Row label="Total Hours Worked"    value={`${data.attendance.totalHoursWorked}h`} />
          <Row label="Early Departures"      value={data.attendance.earlyDepartures} />
          <Row label="Unauthorized Absences" value={data.attendance.unauthorizedAbsences} />

          {/* Leave allowance summary */}
          <div className="mt-3 border border-gray-100 rounded-lg overflow-hidden">
            <div className="bg-gray-50 px-3 py-2 text-xs font-semibold text-gray-600">Leave Allowance</div>
            <div className="grid grid-cols-3 divide-x divide-gray-100">
              <div className="px-3 py-2 text-center">
                <div className="text-xs text-gray-500">Allowance</div>
                <div className="text-sm font-bold text-gray-900 mt-0.5">{data.leaves.leaveAllowanceTotal} day</div>
              </div>
              <div className="px-3 py-2 text-center">
                <div className="text-xs text-gray-500">Taken</div>
                <div className={`text-sm font-bold mt-0.5 ${data.leaves.extraLeaveDays > 0 ? 'text-red-600' : 'text-gray-900'}`}>
                  {data.leaves.totalLeaveDaysTaken} day{data.leaves.totalLeaveDaysTaken !== 1 ? 's' : ''}
                  {data.leaves.extraLeaveDays > 0 && (
                    <span className="ml-1 text-xs font-normal text-red-500">({data.leaves.extraLeaveDays} extra)</span>
                  )}
                </div>
              </div>
              <div className="px-3 py-2 text-center">
                <div className="text-xs text-gray-500">Remaining</div>
                <div className={`text-sm font-bold mt-0.5 ${data.leaves.leaveAllowanceRemaining > 0 ? 'text-green-600' : 'text-gray-500'}`}>
                  {data.leaves.leaveAllowanceRemaining} day{data.leaves.leaveAllowanceRemaining !== 1 ? 's' : ''}
                </div>
              </div>
            </div>
          </div>

          {/* Late arrival breakdown */}
          {data.attendance.lateRows.length > 0 && (
            <div className="mt-3 border border-amber-100 rounded-lg overflow-hidden">
              <div className="bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-700">
                Late Arrivals ({data.attendance.lateArrivals})
              </div>
              {data.attendance.lateRows.map((row, i) => (
                <div key={i} className="flex items-center justify-between px-3 py-2 border-t border-amber-50 text-xs">
                  <span className="text-gray-700">
                    {new Date(row.date).toLocaleDateString('en-PK', { timeZone: 'Asia/Karachi', day: '2-digit', month: 'short' })}
                    {row.checkInTime && (
                      <span className="ml-2 text-gray-400">
                        {new Date(row.checkInTime).toLocaleTimeString('en-PK', { timeZone: 'Asia/Karachi', hour: '2-digit', minute: '2-digit', hour12: true })}
                      </span>
                    )}
                  </span>
                  {row.leaveAbsorbed ? (
                    <span className="text-blue-600 font-medium">Leave used</span>
                  ) : row.deductionType === 'none' ? (
                    <span className="text-green-600 font-medium">Free allowance</span>
                  ) : (
                    <span className="text-red-600 font-medium">
                      – {PKR(row.deductionAmount)} ({row.deductionType.replace('_', ' ')})
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}

          <div className="border-t border-gray-100 my-3" />

          {/* Deductions */}
          <SectionTitle>Deductions</SectionTitle>
          <Row label="Late — hourly"           value={PKR(data.deductions.hourlyDeductions)}  deduction={data.deductions.hourlyDeductions > 0} />
          <Row label="Late — half-day"         value={PKR(data.deductions.halfDayDeductions)} deduction={data.deductions.halfDayDeductions > 0} />
          <Row label="Late — full-day"         value={PKR(data.deductions.fullDayDeductions)} deduction={data.deductions.fullDayDeductions > 0} />
          <Row label="Unauthorized absence"    value={PKR(data.deductions.unauthorizedAbsenceDeductions)} deduction={data.deductions.unauthorizedAbsenceDeductions > 0} />
          {data.deductions.extraLeaveDeductions > 0 && (
            <Row
              label={`Extra leave (${data.leaves.extraLeaveDays} day${data.leaves.extraLeaveDays !== 1 ? 's' : ''} beyond allowance)`}
              value={PKR(data.deductions.extraLeaveDeductions)}
              deduction
            />
          )}

          <div className="border-t border-gray-200 my-2" />
          <Row label="Total Deductions" value={PKR(data.deductions.totalDeductions)} deduction={data.deductions.totalDeductions > 0} bold />

          <div className="border-t border-gray-200 my-2" />

          {/* Rates reference */}
          <div className="bg-gray-50 rounded-lg p-3 mt-3">
            <div className="text-xs font-semibold text-gray-600 mb-2">Salary Rates</div>
            <div className="grid grid-cols-3 gap-2">
              {[
                { label: 'Daily',    value: PKR(data.salary.dailyRate) },
                { label: 'Hourly',   value: PKR(data.salary.hourlyRate) },
                { label: 'Half-day', value: PKR(data.salary.halfDayRate) },
              ].map(({ label, value }) => (
                <div key={label} className="text-center">
                  <div className="text-xs text-gray-500">{label}</div>
                  <div className="text-xs font-semibold text-gray-800 mt-0.5">{value}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Admin formal payroll view (unchanged behaviour)
// ─────────────────────────────────────────────────────────────────────────────
function AdminPayrollView({ userId }: { userId?: string }) {
  const now = new Date();
  const [year, setYear]   = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [records, setRecords]   = useState<PayrollRecord[]>([]);
  const [loading, setLoading]   = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError]     = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [adjForm, setAdjForm] = useState({ type: 'bonus', description: '', amount: '' });
  const [showAdjForm, setShowAdjForm] = useState<string | null>(null);

  const fetchRecords = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ year: String(year), month: String(month) });
      if (userId) params.set('userId', userId);
      const res  = await fetch(`/api/payroll?${params}`);
      const data = await res.json();
      if (data.success) setRecords(data.records);
    } catch { /* silent */ } finally { setLoading(false); }
  }, [year, month, userId]);

  useEffect(() => { fetchRecords(); }, [fetchRecords]);

  const handleGenerate = async () => {
    setGenerating(true); setError(null); setSuccess(null);
    try {
      const body: Record<string, unknown> = { year, month };
      if (userId) body.userId = userId;
      const res  = await fetch('/api/payroll/generate', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (data.success) { setSuccess(`Generated ${data.generated} payroll record(s).`); await fetchRecords(); }
      else setError(data.error);
    } catch { setError('Network error.'); } finally { setGenerating(false); }
  };

  const handleAction = async (id: string, action: string, extraBody?: Record<string, unknown>) => {
    setError(null); setSuccess(null);
    try {
      const res  = await fetch(`/api/payroll/${id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, ...extraBody }),
      });
      const data = await res.json();
      if (data.success) { setSuccess(`Action '${action}' completed.`); await fetchRecords(); }
      else setError(data.error);
    } catch { setError('Network error.'); }
  };

  const handleAddAdj = async (id: string) => {
    await handleAction(id, 'add_adjustment', {
      adjustment: { type: adjForm.type, description: adjForm.description, amount: parseFloat(adjForm.amount) },
    });
    setShowAdjForm(null);
    setAdjForm({ type: 'bonus', description: '', amount: '' });
  };

  return (
    <div className="bg-white border border-gray-200 rounded-xl p-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5">
        <h2 className="text-base font-semibold text-gray-900">Payroll Management</h2>
        <div className="flex items-center gap-2">
          <select value={month} onChange={e => setMonth(Number(e.target.value))}
            className="border border-gray-300 rounded-lg px-2 py-1.5 text-sm text-[#1e2939] focus:outline-none">
            {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
          </select>
          <select value={year} onChange={e => setYear(Number(e.target.value))}
            className="border border-gray-300 rounded-lg px-2 py-1.5 text-sm text-[#1e2939] focus:outline-none">
            {[now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1].map(y => <option key={y} value={y}>{y}</option>)}
          </select>
          <button onClick={handleGenerate} disabled={generating}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-gray-900 hover:bg-gray-800 disabled:bg-gray-200 text-white text-xs font-semibold rounded-lg transition-colors">
            {generating ? 'Generating…' : 'Generate Payroll'}
          </button>
        </div>
      </div>

      {error   && <div className="mb-3 px-3 py-2 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">{error}</div>}
      {success && <div className="mb-3 px-3 py-2 bg-green-50 border border-green-200 rounded-lg text-xs text-green-700">{success}</div>}

      {loading ? (
        <div className="text-center py-10 text-sm text-gray-400">Loading…</div>
      ) : records.length === 0 ? (
        <div className="text-center py-10">
          <div className="text-gray-400 text-sm">No payroll records for this period.</div>
          <p className="text-xs text-gray-400 mt-1">Click &ldquo;Generate Payroll&rdquo; to create draft records.</p>
        </div>
      ) : (
        <div className="space-y-5">
          {records.map((rec) => {
            const empName = userRefName(rec.userId);
            return (
              <div key={rec._id} className="border border-gray-200 rounded-xl overflow-hidden">
                <div className="flex items-center justify-between px-4 py-3 bg-gray-50 border-b border-gray-200">
                  <div>
                    <div className="text-sm font-semibold text-gray-900">{empName}</div>
                    <div className="text-xs text-gray-500">{MONTHS[rec.month - 1]} {rec.year}</div>
                  </div>
                  <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${STATUS_BADGES[rec.status]}`}>
                    {rec.status.charAt(0).toUpperCase() + rec.status.slice(1)}
                  </span>
                </div>

                <div className="p-4 space-y-2.5">
                  <Row label="Base Salary"       value={PKR(rec.baseMonthlySalary)} bold />
                  <Divider />
                  <Row label="Days Present"       value={`${rec.daysPresent} days`} />
                  <Row label="Days Absent"        value={`${rec.daysAbsent} days`} />
                  <Row label="Approved Leaves"    value={`${rec.approvedLeaves} day${rec.approvedLeaves !== 1 ? 's' : ''}`} />
                  <Row label="Late Arrivals"      value={rec.lateArrivals} />
                  <Row label="Total Hours Worked" value={`${rec.totalHoursWorked}h`} />
                  <Row label="Early Departures"   value={rec.earlyDepartures} />
                  <Row label="Unauthorized Absences" value={rec.unauthorizedAbsences} />
                  <Divider />
                  <Row label="Hourly Deductions"       value={PKR(rec.hourlyDeductions)}   deduction />
                  <Row label="Half-day Deductions"     value={PKR(rec.halfDayDeductions)}  deduction />
                  <Row label="Full-day Deductions"     value={PKR(rec.fullDayDeductions)}  deduction />
                  <Row label="Unauth. Absence Deductions" value={PKR(rec.unauthorizedAbsenceDeductions)} deduction />
                  <Row label="Leave Allowance Used"    value={`${rec.leaveAllowanceUsed} day(s)`} />
                  <Divider />

                  {rec.adjustments.length > 0 && (
                    <>
                      {rec.adjustments.map((adj) => (
                        <Row key={adj._id}
                          label={`${adj.type.charAt(0).toUpperCase() + adj.type.slice(1)}: ${adj.description}`}
                          value={PKR(Math.abs(adj.amount))}
                          bonus={adj.type === 'bonus' || (adj.type === 'adjustment' && adj.amount > 0)}
                          deduction={adj.type === 'deduction' || (adj.type === 'adjustment' && adj.amount < 0)} />
                      ))}
                      <Divider />
                    </>
                  )}

                  <Row label="Total Bonuses"    value={PKR(rec.totalBonuses)}    bonus />
                  <Row label="Total Deductions" value={PKR(rec.totalDeductions)} deduction />
                  <Divider />
                  <Row label="Final Salary" value={PKR(rec.finalSalary)} bold large />
                </div>

                {/* Admin controls */}
                <div className="px-4 pb-4 space-y-3">
                  {showAdjForm === rec._id && (
                    <div className="bg-gray-50 rounded-lg p-3 space-y-2">
                      <div className="text-xs font-semibold text-gray-700">Add Adjustment</div>
                      <div className="grid grid-cols-3 gap-2">
                        <select value={adjForm.type} onChange={e => setAdjForm(f => ({ ...f, type: e.target.value }))}
                          className="border border-gray-300 rounded-lg px-2 py-1.5 text-xs text-[#1e2939]">
                          <option value="bonus">Bonus</option>
                          <option value="deduction">Deduction</option>
                          <option value="adjustment">Adjustment</option>
                        </select>
                        <input type="text" placeholder="Description" value={adjForm.description}
                          onChange={e => setAdjForm(f => ({ ...f, description: e.target.value }))}
                          className="border border-gray-300 rounded-lg px-2 py-1.5 text-xs text-[#1e2939]" />
                        <input type="number" placeholder="Amount (PKR)" value={adjForm.amount}
                          onChange={e => setAdjForm(f => ({ ...f, amount: e.target.value }))}
                          className="border border-gray-300 rounded-lg px-2 py-1.5 text-xs text-[#1e2939]" />
                      </div>
                      <div className="flex gap-2">
                        <button onClick={() => handleAddAdj(rec._id)}
                          className="flex-1 py-1.5 text-xs font-semibold bg-gray-900 text-white rounded-lg hover:bg-gray-800">Add</button>
                        <button onClick={() => setShowAdjForm(null)}
                          className="px-3 py-1.5 text-xs border border-gray-300 rounded-lg hover:bg-gray-50">Cancel</button>
                      </div>
                    </div>
                  )}
                  <div className="flex flex-wrap gap-2">
                    {rec.status !== 'finalized' && (
                      <button onClick={() => setShowAdjForm(showAdjForm === rec._id ? null : rec._id)}
                        className="px-3 py-1.5 text-xs font-medium border border-gray-300 rounded-lg hover:bg-gray-50">
                        + Add Adjustment
                      </button>
                    )}
                    {rec.status === 'draft' && (
                      <button onClick={() => handleAction(rec._id, 'approve')}
                        className="px-3 py-1.5 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-lg">
                        Approve
                      </button>
                    )}
                    {rec.status === 'approved' && (
                      <button onClick={() => handleAction(rec._id, 'finalize')}
                        className="px-3 py-1.5 text-xs font-semibold bg-green-600 hover:bg-green-700 text-white rounded-lg">
                        Finalize
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Exported wrapper
// ─────────────────────────────────────────────────────────────────────────────
export default function MonthlySalarySummary({ userId, isAdmin }: Props) {
  if (isAdmin) return <AdminPayrollView userId={userId} />;
  return <LiveSalaryView userId={userId} />;
}

// ─────────────────────────────────────────────────────────────────────────────
// Shared sub-components
// ─────────────────────────────────────────────────────────────────────────────
function SectionTitle({ children }: { children: React.ReactNode }) {
  return <div className="text-xs font-semibold text-gray-500 uppercase tracking-wide mt-3 mb-1">{children}</div>;
}

function Row({ label, value, bold, large, deduction, bonus }: {
  label: string; value: string | number;
  bold?: boolean; large?: boolean; deduction?: boolean; bonus?: boolean;
}) {
  return (
    <div className="flex items-center justify-between py-0.5">
      <span className={`text-sm ${bold ? 'font-semibold text-gray-900' : 'text-gray-600'}`}>{label}</span>
      <span className={`text-sm font-medium ${
        bold && large ? 'text-base font-bold text-gray-900'
        : bold        ? 'font-semibold text-gray-900'
        : deduction   ? 'text-red-600'
        : bonus       ? 'text-green-600'
        :               'text-gray-900'
      }`}>
        {deduction && typeof value === 'string' && value !== 'Rs. 0.00' ? `– ${value}` : value}
        {bonus     && typeof value === 'string' && value !== 'Rs. 0.00' ? ` +${value}` : null}
      </span>
    </div>
  );
}

function Divider() {
  return <div className="border-t border-gray-100 my-1" />;
}
