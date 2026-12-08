'use client';

import { LeaveRequest } from '@/types/attendance';
import { useCallback, useEffect, useState } from 'react';

interface Props {
  userId?: string;
  isAdmin?: boolean;
}

const STATUS_STYLES = {
  pending: 'bg-amber-50 text-amber-700 border-amber-200',
  approved: 'bg-green-50 text-green-700 border-green-200',
  rejected: 'bg-red-50 text-red-700 border-red-200',
};

export default function LeaveRequestPanel({ userId, isAdmin }: Props) {
  const [leaves, setLeaves] = useState<LeaveRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [form, setForm] = useState({
    startDate: '',
    endDate: '',
    reason: '',
    leaveType: 'monthly_allowance',
    duration: 'full_day',
  });

  const fetchLeaves = useCallback(async () => {
    setLoading(true);
    try {
      const url = `/api/leaves${userId ? `?userId=${userId}` : ''}`;
      const res = await fetch(url);
      const data = await res.json();
      if (data.success) setLeaves(data.leaves);
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => { fetchLeaves(); }, [fetchLeaves]);

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch('/api/leaves', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (data.success) {
        setSuccess('Leave request submitted successfully.');
        setShowForm(false);
        setForm({ startDate: '', endDate: '', reason: '', leaveType: 'monthly_allowance', duration: 'full_day' });
        await fetchLeaves();
      } else {
        setError(data.error);
      }
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAction = async (leaveId: string, action: 'approve' | 'reject' | 'cancel', adminNote?: string) => {
    try {
      const res = await fetch(`/api/leaves/${leaveId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, adminNote }),
      });
      const data = await res.json();
      if (data.success) {
        setSuccess(`Leave ${action}d.`);
        await fetchLeaves();
      } else {
        setError(data.error);
      }
    } catch {
      setError('Network error.');
    }
  };

  const pendingLeaves = leaves.filter((l) => l.status === 'pending');
  const otherLeaves = leaves.filter((l) => l.status !== 'pending');

  return (
    <div className="bg-white border border-gray-200 rounded-xl p-5">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-base font-semibold text-gray-900">Leave Requests</h2>
        {!isAdmin && (
          <button
            onClick={() => setShowForm((v) => !v)}
            className="flex items-center gap-1.5 text-xs font-medium text-blue-600 hover:text-blue-800 transition-colors"
          >
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            Apply for Leave
          </button>
        )}
      </div>

      {/* Feedback */}
      {error && (
        <div className="mb-3 px-3 py-2 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">{error}</div>
      )}
      {success && (
        <div className="mb-3 px-3 py-2 bg-green-50 border border-green-200 rounded-lg text-xs text-green-700">{success}</div>
      )}

      {/* Apply form */}
      {showForm && !isAdmin && (
        <form onSubmit={handleApply} className="mb-5 bg-gray-50 rounded-lg p-4 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">Start Date</label>
              <input
                type="date"
                value={form.startDate}
                onChange={(e) => setForm((f) => ({ ...f, startDate: e.target.value }))}
                required
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">End Date</label>
              <input
                type="date"
                value={form.endDate}
                onChange={(e) => setForm((f) => ({ ...f, endDate: e.target.value }))}
                required
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">Leave Type</label>
              <select
                value={form.leaveType}
                onChange={(e) => setForm((f) => ({ ...f, leaveType: e.target.value }))}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="monthly_allowance">Monthly Paid Leave</option>
                <option value="unpaid">Unpaid Leave</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">Duration</label>
              <select
                value={form.duration}
                onChange={(e) => setForm((f) => ({ ...f, duration: e.target.value }))}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="full_day">Full Day</option>
                <option value="half_day">Half Day</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">Reason</label>
            <textarea
              value={form.reason}
              onChange={(e) => setForm((f) => ({ ...f, reason: e.target.value }))}
              required
              rows={2}
              placeholder="Briefly describe your reason for leave..."
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
            />
          </div>
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-200 disabled:text-gray-400 text-white text-sm font-semibold py-2 rounded-lg transition-colors"
            >
              {submitting ? 'Submitting...' : 'Submit Request'}
            </button>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2 text-sm font-medium text-gray-600 hover:text-gray-900 border border-gray-300 rounded-lg transition-colors"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="text-center py-8 text-sm text-gray-400">Loading...</div>
      ) : leaves.length === 0 ? (
        <div className="text-center py-8">
          <div className="text-gray-400 text-sm">No leave requests</div>
        </div>
      ) : (
        <div className="space-y-3">
          {/* Pending first */}
          {pendingLeaves.map((leave) => (
            <LeaveCard
              key={leave._id}
              leave={leave}
              isAdmin={isAdmin}
              onAction={handleAction}
            />
          ))}
          {otherLeaves.map((leave) => (
            <LeaveCard
              key={leave._id}
              leave={leave}
              isAdmin={isAdmin}
              onAction={handleAction}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function LeaveCard({
  leave,
  isAdmin,
  onAction,
}: {
  leave: LeaveRequest;
  isAdmin?: boolean;
  onAction: (id: string, action: 'approve' | 'reject' | 'cancel', note?: string) => void;
}) {
  const [adminNote, setAdminNote] = useState('');
  const [showNoteInput, setShowNoteInput] = useState(false);
  const [pendingAction, setPendingAction] = useState<'approve' | 'reject' | null>(null);

  const username = typeof leave.userId === 'object' ? leave.userId.username : leave.userId;

  const confirmAction = (action: 'approve' | 'reject') => {
    onAction(leave._id, action, adminNote);
    setShowNoteInput(false);
    setAdminNote('');
    setPendingAction(null);
  };

  return (
    <div className="border border-gray-200 rounded-lg p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          {isAdmin && (
            <div className="text-xs font-semibold text-gray-900 mb-0.5">{username}</div>
          )}
          <div className="flex items-center gap-2 flex-wrap">
            <span
              className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border ${
                STATUS_STYLES[leave.status]
              }`}
            >
              {leave.status.charAt(0).toUpperCase() + leave.status.slice(1)}
            </span>
            <span className="text-xs text-gray-500">
              {leave.leaveType === 'monthly_allowance' ? 'Monthly Paid' : leave.leaveType}
            </span>
            <span className="text-xs text-gray-500">• {leave.duration === 'half_day' ? 'Half Day' : 'Full Day'}</span>
          </div>
          <div className="mt-1 text-xs text-gray-700">
            {new Date(leave.startDate).toLocaleDateString('en-PK')}
            {leave.startDate !== leave.endDate && ` → ${new Date(leave.endDate).toLocaleDateString('en-PK')}`}
            <span className="ml-1 text-gray-400">({leave.workingDaysCovered} working day{leave.workingDaysCovered !== 1 ? 's' : ''})</span>
          </div>
          <div className="mt-1 text-xs text-gray-500 italic">&ldquo;{leave.reason}&rdquo;</div>
          {leave.adminNote && (
            <div className="mt-1 text-xs text-gray-500">Admin note: {leave.adminNote}</div>
          )}
        </div>
      </div>

      {/* Admin actions */}
      {isAdmin && leave.status === 'pending' && (
        <div className="mt-3">
          {!showNoteInput ? (
            <div className="flex gap-2">
              <button
                onClick={() => { setPendingAction('approve'); setShowNoteInput(true); }}
                className="flex-1 py-1.5 text-xs font-semibold bg-green-600 hover:bg-green-700 text-white rounded-lg transition-colors"
              >
                Approve
              </button>
              <button
                onClick={() => { setPendingAction('reject'); setShowNoteInput(true); }}
                className="flex-1 py-1.5 text-xs font-semibold bg-red-500 hover:bg-red-600 text-white rounded-lg transition-colors"
              >
                Reject
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              <input
                type="text"
                placeholder={`Optional note for ${pendingAction}...`}
                value={adminNote}
                onChange={(e) => setAdminNote(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <div className="flex gap-2">
                <button
                  onClick={() => pendingAction && confirmAction(pendingAction)}
                  className={`flex-1 py-1.5 text-xs font-semibold text-white rounded-lg transition-colors ${
                    pendingAction === 'approve'
                      ? 'bg-green-600 hover:bg-green-700'
                      : 'bg-red-500 hover:bg-red-600'
                  }`}
                >
                  Confirm {pendingAction}
                </button>
                <button
                  onClick={() => { setShowNoteInput(false); setAdminNote(''); setPendingAction(null); }}
                  className="px-3 py-1.5 text-xs font-medium border border-gray-300 rounded-lg hover:bg-gray-50"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Employee: cancel pending */}
      {!isAdmin && leave.status === 'pending' && (
        <div className="mt-2">
          <button
            onClick={() => onAction(leave._id, 'cancel')}
            className="text-xs text-gray-500 hover:text-red-600 underline transition-colors"
          >
            Cancel request
          </button>
        </div>
      )}
    </div>
  );
}
