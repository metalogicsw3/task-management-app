'use client';

import { PayrollRecord } from '@/types/attendance';
import { useCallback, useEffect, useState } from 'react';

interface Props {
  userId?: string;
  isAdmin?: boolean;
}

const PKR = (amount: number) =>
  `Rs. ${amount.toLocaleString('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const STATUS_BADGES: Record<string, string> = {
  draft: 'bg-gray-100 text-gray-600 border-gray-200',
  approved: 'bg-blue-50 text-blue-700 border-blue-200',
  finalized: 'bg-green-50 text-green-700 border-green-200',
};

export default function MonthlySalarySummary({ userId, isAdmin }: Props) {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [records, setRecords] = useState<PayrollRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [adjForm, setAdjForm] = useState({ type: 'bonus', description: '', amount: '' });
  const [showAdjForm, setShowAdjForm] = useState<string | null>(null); // payrollId

  const fetchRecords = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ year: String(year), month: String(month) });
      if (userId) params.set('userId', userId);
      const res = await fetch(`/api/payroll?${params}`);
      const data = await res.json();
      if (data.success) setRecords(data.records);
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  }, [year, month, userId]);

  useEffect(() => { fetchRecords(); }, [fetchRecords]);

  const handleGenerate = async () => {
    setGenerating(true);
    setError(null);
    setSuccess(null);
    try {
      const body: Record<string, unknown> = { year, month };
      if (userId) body.userId = userId;
      const res = await fetch('/api/payroll/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (data.success) {
        setSuccess(`Generated ${data.generated} payroll record(s).`);
        await fetchRecords();
      } else {
        setError(data.error);
      }
    } catch {
      setError('Network error.');
    } finally {
      setGenerating(false);
    }
  };

  const handleAction = async (id: string, action: string, extraBody?: Record<string, unknown>) => {
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch(`/api/payroll/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, ...extraBody }),
      });
      const data = await res.json();
      if (data.success) {
        setSuccess(`Action '${action}' completed.`);
        await fetchRecords();
      } else {
        setError(data.error);
      }
    } catch {
      setError('Network error.');
    }
  };

  const handleAddAdj = async (id: string) => {
    await handleAction(id, 'add_adjustment', {
      adjustment: {
        type: adjForm.type,
        description: adjForm.description,
        amount: parseFloat(adjForm.amount),
      },
    });
    setShowAdjForm(null);
    setAdjForm({ type: 'bonus', description: '', amount: '' });
  };

  const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

  return (
    <div className="bg-white border border-gray-200 rounded-xl p-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5">
        <h2 className="text-base font-semibold text-gray-900">
          {isAdmin ? 'Payroll Management' : 'Monthly Salary'}
        </h2>
        <div className="flex items-center gap-2">
          <select
            value={month}
            onChange={(e) => setMonth(Number(e.target.value))}
            className="border border-gray-300 rounded-lg px-2 py-1.5 text-sm focus:outline-none"
          >
            {MONTHS.map((m, i) => (
              <option key={m} value={i + 1}>{m}</option>
            ))}
          </select>
          <select
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className="border border-gray-300 rounded-lg px-2 py-1.5 text-sm focus:outline-none"
          >
            {[now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1].map((y) => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
          {isAdmin && (
            <button
              onClick={handleGenerate}
              disabled={generating}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-gray-900 hover:bg-gray-800 disabled:bg-gray-200 text-white text-xs font-semibold rounded-lg transition-colors"
            >
              {generating ? 'Generating...' : 'Generate Payroll'}
            </button>
          )}
        </div>
      </div>

      {error && <div className="mb-3 px-3 py-2 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">{error}</div>}
      {success && <div className="mb-3 px-3 py-2 bg-green-50 border border-green-200 rounded-lg text-xs text-green-700">{success}</div>}

      {loading ? (
        <div className="text-center py-10 text-sm text-gray-400">Loading...</div>
      ) : records.length === 0 ? (
        <div className="text-center py-10">
          <div className="text-gray-400 text-sm">No payroll records for this period.</div>
          {isAdmin && (
            <p className="text-xs text-gray-400 mt-1">Click &ldquo;Generate Payroll&rdquo; to create draft records.</p>
          )}
        </div>
      ) : (
        <div className="space-y-5">
          {records.map((rec) => {
            const empName =
              typeof rec.userId === 'object' ? rec.userId.username : rec.userId;
            return (
              <div key={rec._id} className="border border-gray-200 rounded-xl overflow-hidden">
                {/* Header */}
                <div className="flex items-center justify-between px-4 py-3 bg-gray-50 border-b border-gray-200">
                  <div>
                    {isAdmin && (
                      <div className="text-sm font-semibold text-gray-900">{empName}</div>
                    )}
                    <div className="text-xs text-gray-500">
                      {MONTHS[rec.month - 1]} {rec.year}
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                      STATUS_BADGES[rec.status]
                    }`}
                  >
                    {rec.status.charAt(0).toUpperCase() + rec.status.slice(1)}
                  </span>
                </div>

                {/* Salary breakdown */}
                <div className="p-4 space-y-2.5">
                  <Row label="Base Salary" value={PKR(rec.baseMonthlySalary)} bold />
                  <Divider />

                  <Row label="Days Present" value={`${rec.daysPresent} days`} />
                  <Row label="Days Absent" value={`${rec.daysAbsent} days`} />
                  <Row label="Approved Leaves" value={`${rec.approvedLeaves} day${rec.approvedLeaves !== 1 ? 's' : ''}`} />
                  <Row label="Late Arrivals" value={rec.lateArrivals} />
                  <Row label="Total Hours Worked" value={`${rec.totalHoursWorked}h`} />
                  <Row label="Early Departures" value={rec.earlyDepartures} />
                  <Row label="Unauthorized Absences" value={rec.unauthorizedAbsences} />
                  <Divider />

                  <Row label="Hourly Deductions" value={PKR(rec.hourlyDeductions)} deduction />
                  <Row label="Half-day Deductions" value={PKR(rec.halfDayDeductions)} deduction />
                  <Row label="Full-day Deductions" value={PKR(rec.fullDayDeductions)} deduction />
                  <Row label="Unauthorized Absence Deductions" value={PKR(rec.unauthorizedAbsenceDeductions)} deduction />
                  <Row label="Leave Allowance Used" value={`${rec.leaveAllowanceUsed} day(s)`} />
                  <Divider />

                  {/* Adjustments */}
                  {rec.adjustments.length > 0 && (
                    <>
                      {rec.adjustments.map((adj) => (
                        <Row
                          key={adj._id}
                          label={`${adj.type.charAt(0).toUpperCase() + adj.type.slice(1)}: ${adj.description}`}
                          value={PKR(Math.abs(adj.amount))}
                          bonus={adj.type === 'bonus' || (adj.type === 'adjustment' && adj.amount > 0)}
                          deduction={adj.type === 'deduction' || (adj.type === 'adjustment' && adj.amount < 0)}
                        />
                      ))}
                      <Divider />
                    </>
                  )}

                  <Row label="Total Bonuses" value={PKR(rec.totalBonuses)} bonus />
                  <Row label="Total Deductions" value={PKR(rec.totalDeductions)} deduction />
                  <Divider />
                  <Row label="Final Salary" value={PKR(rec.finalSalary)} bold large />
                </div>

                {/* Admin controls */}
                {isAdmin && (
                  <div className="px-4 pb-4 space-y-3">
                    {/* Adjustment form */}
                    {showAdjForm === rec._id ? (
                      <div className="bg-gray-50 rounded-lg p-3 space-y-2">
                        <div className="text-xs font-semibold text-gray-700">Add Adjustment</div>
                        <div className="grid grid-cols-3 gap-2">
                          <select
                            value={adjForm.type}
                            onChange={(e) => setAdjForm((f) => ({ ...f, type: e.target.value }))}
                            className="border border-gray-300 rounded-lg px-2 py-1.5 text-xs"
                          >
                            <option value="bonus">Bonus</option>
                            <option value="deduction">Deduction</option>
                            <option value="adjustment">Adjustment</option>
                          </select>
                          <input
                            type="text"
                            placeholder="Description"
                            value={adjForm.description}
                            onChange={(e) => setAdjForm((f) => ({ ...f, description: e.target.value }))}
                            className="border border-gray-300 rounded-lg px-2 py-1.5 text-xs"
                          />
                          <input
                            type="number"
                            placeholder="Amount (PKR)"
                            value={adjForm.amount}
                            onChange={(e) => setAdjForm((f) => ({ ...f, amount: e.target.value }))}
                            className="border border-gray-300 rounded-lg px-2 py-1.5 text-xs"
                          />
                        </div>
                        <div className="flex gap-2">
                          <button
                            onClick={() => handleAddAdj(rec._id)}
                            className="flex-1 py-1.5 text-xs font-semibold bg-gray-900 text-white rounded-lg hover:bg-gray-800"
                          >
                            Add
                          </button>
                          <button
                            onClick={() => setShowAdjForm(null)}
                            className="px-3 py-1.5 text-xs border border-gray-300 rounded-lg hover:bg-gray-50"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : null}

                    <div className="flex flex-wrap gap-2">
                      {rec.status !== 'finalized' && (
                        <button
                          onClick={() => setShowAdjForm(showAdjForm === rec._id ? null : rec._id)}
                          className="px-3 py-1.5 text-xs font-medium border border-gray-300 rounded-lg hover:bg-gray-50"
                        >
                          + Add Adjustment
                        </button>
                      )}
                      {rec.status === 'draft' && (
                        <button
                          onClick={() => handleAction(rec._id, 'approve')}
                          className="px-3 py-1.5 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-lg"
                        >
                          Approve
                        </button>
                      )}
                      {rec.status === 'approved' && (
                        <button
                          onClick={() => handleAction(rec._id, 'finalize')}
                          className="px-3 py-1.5 text-xs font-semibold bg-green-600 hover:bg-green-700 text-white rounded-lg"
                        >
                          Finalize
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function Row({
  label,
  value,
  bold,
  large,
  deduction,
  bonus,
}: {
  label: string;
  value: string | number;
  bold?: boolean;
  large?: boolean;
  deduction?: boolean;
  bonus?: boolean;
}) {
  return (
    <div className="flex items-center justify-between">
      <span className={`text-sm ${bold ? 'font-semibold text-gray-900' : 'text-gray-600'}`}>
        {label}
      </span>
      <span
        className={`text-sm font-medium ${
          bold && large
            ? 'text-base font-bold text-gray-900'
            : bold
            ? 'font-semibold text-gray-900'
            : deduction
            ? 'text-red-600'
            : bonus
            ? 'text-green-600'
            : 'text-gray-900'
        }`}
      >
        {deduction && typeof value === 'string' && value !== 'Rs. 0.00' ? `– ${value}` : value}
        {bonus && typeof value === 'string' && value !== 'Rs. 0.00' ? ` +${value}` : null}
      </span>
    </div>
  );
}

function Divider() {
  return <div className="border-t border-gray-100 my-1" />;
}
