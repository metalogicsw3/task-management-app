'use client';

import { LeaveRequest } from '@/types/attendance';
import { useCallback, useEffect, useState } from 'react';

interface Props {
  userId?: string;
  isAdmin?: boolean;
}

interface TeamUser { id: string; username: string; }

const STATUS_STYLES: Record<string, string> = {
  pending:  'bg-amber-50 text-amber-700 border-amber-200',
  approved: 'bg-green-50 text-green-700 border-green-200',
  rejected: 'bg-red-50 text-red-700 border-red-200',
};

const INPUT = 'w-full border border-gray-300 rounded-lg px-3 py-2 text-sm text-[#1e2939] focus:outline-none focus:ring-2 focus:ring-blue-500';

export default function LeaveRequestPanel({ userId, isAdmin }: Props) {
  const [leaves, setLeaves]         = useState<LeaveRequest[]>([]);
  const [loading, setLoading]       = useState(true);
  const [users, setUsers]           = useState<TeamUser[]>([]);
  const [showForm, setShowForm]     = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError]           = useState<string | null>(null);
  const [success, setSuccess]       = useState<string | null>(null);

  const emptyForm = {
    userId: '', startDate: '', endDate: '', reason: '',
    leaveType: 'monthly_allowance', duration: 'full_day', autoApprove: true,
  };
  const [form, setForm] = useState(emptyForm);

  const fetchLeaves = useCallback(async () => {
    setLoading(true);
    try {
      const url  = `/api/leaves${userId ? `?userId=${userId}` : ''}`;
      const res  = await fetch(url);
      const data = await res.json();
      if (data.success) setLeaves(data.leaves);
    } catch { /* silent */ } finally { setLoading(false); }
  }, [userId]);

  useEffect(() => { fetchLeaves(); }, [fetchLeaves]);

  useEffect(() => {
    if (isAdmin) {
      fetch('/api/users').then(r => r.json()).then(d => {
        if (d.success) setUsers(d.users);
      });
    }
  }, [isAdmin]);

  const openForm = () => {
    setForm({ ...emptyForm, userId: userId || '' });
    setError(null); setSuccess(null);
    setShowForm(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true); setError(null); setSuccess(null);
    try {
      const payload: Record<string, unknown> = {
        startDate: form.startDate, endDate: form.endDate,
        reason: form.reason, leaveType: form.leaveType, duration: form.duration,
      };
      if (isAdmin) { payload.userId = form.userId; payload.autoApprove = form.autoApprove; }
      const res  = await fetch('/api/leaves', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (data.success) {
        setSuccess(isAdmin
          ? `Leave added${form.autoApprove ? ' and approved' : ''} successfully.`
          : 'Leave request submitted successfully.');
        setShowForm(false); setForm(emptyForm);
        await fetchLeaves();
      } else { setError(data.error); }
    } catch { setError('Network error. Please try again.'); }
    finally   { setSubmitting(false); }
  };

  const handleAction = async (
    leaveId: string,
    action: 'approve' | 'reject' | 'cancel',
    adminNote?: string
  ) => {
    setError(null); setSuccess(null);
    try {
      const res  = await fetch(`/api/leaves/${leaveId}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, adminNote }),
      });
      const data = await res.json();
      if (data.success) { setSuccess(`Leave ${action}d.`); await fetchLeaves(); }
      else setError(data.error);
    } catch { setError('Network error.'); }
  };

  const handleDelete = async (leaveId: string) => {
    if (!window.confirm('Delete this leave record? If it was approved, the employee\'s attendance records will be reset and their leave balance will be restored.')) return;
    setError(null); setSuccess(null);
    try {
      const res  = await fetch(`/api/leaves/${leaveId}`, { method: 'DELETE' });
      const data = await res.json();
      if (data.success) {
        setSuccess('Leave record deleted. Attendance and leave balance updated.');
        await fetchLeaves();
      } else { setError(data.error); }
    } catch { setError('Network error.'); }
  };

  const pendingLeaves = leaves.filter(l => l.status === 'pending');
  const otherLeaves   = leaves.filter(l => l.status !== 'pending');

  return (
    <div className="bg-white border border-gray-200 rounded-xl p-5">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-base font-semibold text-gray-900">
          {isAdmin ? 'Leave Requests' : 'My Leaves'}
        </h2>
        <button
          onClick={openForm}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-gray-900 hover:bg-gray-800 text-white text-xs font-semibold rounded-lg transition-colors"
        >
          <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          {isAdmin ? 'Add Leave' : 'Apply for Leave'}
        </button>
      </div>

      {error   && <div className="mb-3 px-3 py-2 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">{error}</div>}
      {success && <div className="mb-3 px-3 py-2 bg-green-50 border border-green-200 rounded-lg text-xs text-green-700">{success}</div>}

      {/* Add / Apply form */}
      {showForm && (
        <form onSubmit={handleSubmit} className="mb-5 bg-gray-50 border border-gray-200 rounded-xl p-4 space-y-3">
          <div className="text-sm font-semibold text-gray-800">
            {isAdmin ? 'Add Leave on Behalf of Employee' : 'Apply for Leave'}
          </div>
          {isAdmin && (
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">Employee <span className="text-red-500">*</span></label>
              <select value={form.userId} onChange={e => setForm(f => ({ ...f, userId: e.target.value }))} required className={INPUT}>
                <option value="">Select employee…</option>
                {users.map(u => <option key={u.id} value={u.id}>{u.username}</option>)}
              </select>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">Start Date <span className="text-red-500">*</span></label>
              <input type="date" required value={form.startDate} onChange={e => setForm(f => ({ ...f, startDate: e.target.value }))} className={INPUT} />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">End Date <span className="text-red-500">*</span></label>
              <input type="date" required value={form.endDate} onChange={e => setForm(f => ({ ...f, endDate: e.target.value }))} className={INPUT} />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">Leave Type</label>
              <select value={form.leaveType} onChange={e => setForm(f => ({ ...f, leaveType: e.target.value }))} className={INPUT}>
                <option value="monthly_allowance">Monthly Paid Leave</option>
                <option value="unpaid">Unpaid Leave</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">Duration</label>
              <select value={form.duration} onChange={e => setForm(f => ({ ...f, duration: e.target.value }))} className={INPUT}>
                <option value="full_day">Full Day</option>
                <option value="half_day">Half Day</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">Reason <span className="text-red-500">*</span></label>
            <textarea required rows={2} value={form.reason}
              onChange={e => setForm(f => ({ ...f, reason: e.target.value }))}
              placeholder="Briefly describe the reason for leave…"
              className={INPUT + ' resize-none'} />
          </div>
          {isAdmin && (
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={form.autoApprove}
                onChange={e => setForm(f => ({ ...f, autoApprove: e.target.checked }))} className="rounded" />
              <span className="text-xs text-gray-700">
                Mark as <strong>Approved</strong> immediately (backdated / pre-approved leave)
              </span>
            </label>
          )}
          <div className="flex gap-2 pt-1">
            <button type="submit" disabled={submitting}
              className="flex-1 bg-gray-900 hover:bg-gray-800 disabled:bg-gray-200 disabled:text-gray-400 text-white text-sm font-semibold py-2 rounded-lg transition-colors">
              {submitting ? 'Saving…' : isAdmin ? 'Add Leave' : 'Submit Request'}
            </button>
            <button type="button" onClick={() => setShowForm(false)}
              className="px-4 py-2 text-sm font-medium text-gray-600 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors">
              Cancel
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="text-center py-8 text-sm text-gray-400">Loading…</div>
      ) : leaves.length === 0 ? (
        <div className="text-center py-8 text-gray-400 text-sm">No leave requests yet.</div>
      ) : (
        <div className="space-y-3">
          {pendingLeaves.map(leave => (
            <LeaveCard key={leave._id} leave={leave} isAdmin={isAdmin}
              onAction={handleAction} onDelete={handleDelete} />
          ))}
          {otherLeaves.map(leave => (
            <LeaveCard key={leave._id} leave={leave} isAdmin={isAdmin}
              onAction={handleAction} onDelete={handleDelete} />
          ))}
        </div>
      )}
    </div>
  );
}

function LeaveCard({
  leave, isAdmin, onAction, onDelete,
}: {
  leave: LeaveRequest;
  isAdmin?: boolean;
  onAction: (id: string, action: 'approve' | 'reject' | 'cancel', note?: string) => void;
  onDelete: (id: string) => void;
}) {
  const [adminNote, setAdminNote]         = useState('');
  const [showNoteInput, setShowNoteInput] = useState(false);
  const [pendingAction, setPendingAction] = useState<'approve' | 'reject' | null>(null);

  const username = typeof leave.userId === 'object' ? leave.userId.username : leave.userId;

  const confirmAction = (action: 'approve' | 'reject') => {
    onAction(leave._id, action, adminNote);
    setShowNoteInput(false); setAdminNote(''); setPendingAction(null);
  };

  return (
    <div className="border border-gray-200 rounded-lg p-3">
      <div className="min-w-0">
        {isAdmin && <div className="text-xs font-semibold text-gray-900 mb-1">{username}</div>}
        <div className="flex items-center gap-2 flex-wrap">
          <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border ${STATUS_STYLES[leave.status]}`}>
            {leave.status.charAt(0).toUpperCase() + leave.status.slice(1)}
          </span>
          <span className="text-xs text-gray-500">
            {leave.leaveType === 'monthly_allowance' ? 'Monthly Paid' : leave.leaveType}
          </span>
          <span className="text-xs text-gray-500">
            • {leave.duration === 'half_day' ? 'Half Day' : 'Full Day'}
          </span>
        </div>
        <div className="mt-1 text-xs text-gray-700">
          {new Date(leave.startDate).toLocaleDateString('en-PK')}
          {leave.startDate !== leave.endDate && ` → ${new Date(leave.endDate).toLocaleDateString('en-PK')}`}
          <span className="ml-1 text-gray-400">
            ({leave.workingDaysCovered} working day{leave.workingDaysCovered !== 1 ? 's' : ''})
          </span>
        </div>
        <div className="mt-1 text-xs text-gray-500 italic">&ldquo;{leave.reason}&rdquo;</div>
        {leave.adminNote && (
          <div className="mt-1 text-xs text-gray-400">Note: {leave.adminNote}</div>
        )}
      </div>

      {/* Admin: approve / reject for pending */}
      {isAdmin && leave.status === 'pending' && (
        <div className="mt-3">
          {!showNoteInput ? (
            <div className="flex gap-2">
              <button onClick={() => { setPendingAction('approve'); setShowNoteInput(true); }}
                className="flex-1 py-1.5 text-xs font-semibold bg-green-600 hover:bg-green-700 text-white rounded-lg transition-colors">
                Approve
              </button>
              <button onClick={() => { setPendingAction('reject'); setShowNoteInput(true); }}
                className="flex-1 py-1.5 text-xs font-semibold bg-red-500 hover:bg-red-600 text-white rounded-lg transition-colors">
                Reject
              </button>
              <button onClick={() => onDelete(leave._id)}
                className="px-3 py-1.5 text-xs font-semibold text-red-500 hover:text-red-700 border border-red-200 hover:bg-red-50 rounded-lg transition-colors"
                title="Delete this leave record">
                Delete
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              <input type="text"
                placeholder={`Optional note for ${pendingAction}…`}
                value={adminNote} onChange={e => setAdminNote(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-2.5 py-1.5 text-xs text-[#1e2939] focus:outline-none focus:ring-2 focus:ring-blue-500" />
              <div className="flex gap-2">
                <button onClick={() => pendingAction && confirmAction(pendingAction)}
                  className={`flex-1 py-1.5 text-xs font-semibold text-white rounded-lg transition-colors ${
                    pendingAction === 'approve' ? 'bg-green-600 hover:bg-green-700' : 'bg-red-500 hover:bg-red-600'
                  }`}>
                  Confirm {pendingAction}
                </button>
                <button onClick={() => { setShowNoteInput(false); setAdminNote(''); setPendingAction(null); }}
                  className="px-3 py-1.5 text-xs font-medium border border-gray-300 rounded-lg hover:bg-gray-50">
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Admin: delete button for approved / rejected leaves */}
      {isAdmin && leave.status !== 'pending' && (
        <div className="mt-3 flex justify-end">
          <button
            onClick={() => onDelete(leave._id)}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-500 hover:text-red-700 border border-red-200 hover:bg-red-50 rounded-lg transition-colors"
          >
            <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
            </svg>
            {leave.status === 'approved' ? 'Delete & reset balance' : 'Delete'}
          </button>
        </div>
      )}

      {/* Employee: cancel pending */}
      {!isAdmin && leave.status === 'pending' && (
        <div className="mt-2">
          <button onClick={() => onAction(leave._id, 'cancel')}
            className="text-xs text-gray-500 hover:text-red-600 underline transition-colors">
            Cancel request
          </button>
        </div>
      )}
    </div>
  );
}
