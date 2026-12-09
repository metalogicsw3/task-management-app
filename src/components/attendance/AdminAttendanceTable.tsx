'use client';

import { AttendanceRecord } from '@/types/attendance';
import { useCallback, useEffect, useState } from 'react';

const STATUS_STYLES: Record<string, string> = {
  present: 'bg-green-50 text-green-700 border-green-200',
  late: 'bg-amber-50 text-amber-700 border-amber-200',
  absent: 'bg-red-50 text-red-700 border-red-200',
  on_leave: 'bg-blue-50 text-blue-700 border-blue-200',
  half_day: 'bg-purple-50 text-purple-700 border-purple-200',
  holiday: 'bg-teal-50 text-teal-700 border-teal-200',
  weekend: 'bg-gray-50 text-gray-400 border-gray-200',
};

const ALL_STATUSES = ['present', 'late', 'absent', 'on_leave', 'half_day', 'holiday', 'weekend'];

function fmt(isoStr: string | null): string {
  if (!isoStr) return '—';
  return new Date(isoStr).toLocaleTimeString('en-PK', {
    timeZone: 'Asia/Karachi',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

function fmtDate(isoStr: string): string {
  return new Date(isoStr).toLocaleDateString('en-PK', {
    timeZone: 'Asia/Karachi',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

/** Convert a UTC ISO string to a local datetime-local input value (PKT) */
function toLocalInput(isoStr: string): string {
  if (!isoStr) return '';
  // Format as YYYY-MM-DDTHH:MM in PKT for datetime-local input
  const d = new Date(isoStr);
  const pkt = new Date(d.toLocaleString('en-US', { timeZone: 'Asia/Karachi' }));
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pkt.getFullYear()}-${pad(pkt.getMonth() + 1)}-${pad(pkt.getDate())}T${pad(pkt.getHours())}:${pad(pkt.getMinutes())}`;
}

/** Convert a datetime-local string (assumed PKT) to ISO UTC string */
function fromLocalInput(val: string): string {
  if (!val) return '';
  // val is "YYYY-MM-DDTHH:MM" — treat as PKT (+05:00)
  return new Date(`${val}:00+05:00`).toISOString();
}

interface User {
  id: string;
  username: string;
}

const INPUT = 'w-full border border-gray-300 rounded-lg px-3 py-2 text-sm text-[#1e2939] focus:outline-none focus:ring-2 focus:ring-blue-500';

export default function AdminAttendanceTable() {
  const now = new Date();
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [users, setUsers] = useState<User[]>([]);

  // Filters
  const [filterUser, setFilterUser] = useState('');
  const [filterMonth, setFilterMonth] = useState(
    `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  );
  const [filterStatus, setFilterStatus] = useState('');

  // Add new record modal
  const [showAdd, setShowAdd] = useState(false);
  const [addForm, setAddForm] = useState({
    userId: '',
    date: '',
    checkInTime: '',
    checkOutTime: '',
    status: 'present',
    isUnauthorizedAbsence: false,
    reason: '',
  });

  // Edit/correction modal
  const [editRecord, setEditRecord] = useState<AttendanceRecord | null>(null);
  const [correctionNote, setCorrectionNote] = useState('');
  const [editCheckIn, setEditCheckIn] = useState('');
  const [editCheckOut, setEditCheckOut] = useState('');
  const [editStatus, setEditStatus] = useState('');
  const [editUnauth, setEditUnauth] = useState(false);

  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  useEffect(() => {
    fetch('/api/users').then((r) => r.json()).then((d) => {
      if (d.success) setUsers(d.users);
    });
  }, []);

  const fetchRecords = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ limit: '200' });
      if (filterUser) params.set('userId', filterUser);
      if (filterMonth) params.set('month', filterMonth);
      if (filterStatus) params.set('status', filterStatus);
      const res = await fetch(`/api/attendance?${params}`);
      const data = await res.json();
      if (data.success) setRecords(data.records);
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  }, [filterUser, filterMonth, filterStatus]);

  useEffect(() => { fetchRecords(); }, [fetchRecords]);

  // ── Add new record ────────────────────────────────────────────────────────
  const openAdd = () => {
    // Default date to today in PKT
    const pkt = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Karachi' }));
    const pad = (n: number) => String(n).padStart(2, '0');
    const todayStr = `${pkt.getFullYear()}-${pad(pkt.getMonth() + 1)}-${pad(pkt.getDate())}`;
    setAddForm({
      userId: filterUser || '',
      date: todayStr,
      checkInTime: '',
      checkOutTime: '',
      status: 'present',
      isUnauthorizedAbsence: false,
      reason: '',
    });
    setMessage(null);
    setShowAdd(true);
  };

  const saveAdd = async () => {
    if (!addForm.userId || !addForm.date || !addForm.status || !addForm.reason.trim()) {
      setMessage({ text: 'Employee, date, status and reason are required.', type: 'error' });
      return;
    }
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch('/api/attendance/admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: addForm.userId,
          date: addForm.date,
          checkInTime: addForm.checkInTime ? fromLocalInput(`${addForm.date}T${addForm.checkInTime}`) : null,
          checkOutTime: addForm.checkOutTime ? fromLocalInput(`${addForm.date}T${addForm.checkOutTime}`) : null,
          status: addForm.status,
          isUnauthorizedAbsence: addForm.isUnauthorizedAbsence,
          reason: addForm.reason.trim(),
        }),
      });
      const data = await res.json();
      if (data.success) {
        setMessage({ text: 'Attendance record added.', type: 'success' });
        setShowAdd(false);
        await fetchRecords();
      } else {
        setMessage({ text: data.error, type: 'error' });
      }
    } catch {
      setMessage({ text: 'Network error.', type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  // ── Edit existing record ──────────────────────────────────────────────────
  const openEdit = (rec: AttendanceRecord) => {
    setEditRecord(rec);
    setCorrectionNote('');
    setEditCheckIn(rec.checkInTime ? toLocalInput(rec.checkInTime) : '');
    setEditCheckOut(rec.checkOutTime ? toLocalInput(rec.checkOutTime) : '');
    setEditStatus(rec.status);
    setEditUnauth(rec.isUnauthorizedAbsence);
    setMessage(null);
  };

  const saveCorrection = async () => {
    if (!editRecord || !correctionNote.trim()) {
      setMessage({ text: 'A reason is required for corrections.', type: 'error' });
      return;
    }
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch('/api/attendance/admin', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recordId: editRecord._id,
          checkInTime: editCheckIn ? fromLocalInput(editCheckIn) : null,
          checkOutTime: editCheckOut ? fromLocalInput(editCheckOut) : null,
          status: editStatus,
          isUnauthorizedAbsence: editUnauth,
          reason: correctionNote.trim(),
        }),
      });
      const data = await res.json();
      if (data.success) {
        setMessage({ text: 'Record corrected.', type: 'success' });
        setEditRecord(null);
        await fetchRecords();
      } else {
        setMessage({ text: data.error, type: 'error' });
      }
    } catch {
      setMessage({ text: 'Network error.', type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
      {/* Filters + Add button */}
      <div className="px-5 py-4 border-b border-gray-200 bg-gray-50 flex flex-wrap gap-3 items-center justify-between">
        <h2 className="text-base font-semibold text-gray-900">Attendance Records</h2>
        <div className="flex flex-wrap gap-2">
          <select
            value={filterUser}
            onChange={(e) => setFilterUser(e.target.value)}
            className="border border-gray-300 rounded-lg px-2.5 py-1.5 text-sm text-[#1e2939] focus:outline-none"
          >
            <option value="">All Employees</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>{u.username}</option>
            ))}
          </select>
          <input
            type="month"
            value={filterMonth}
            onChange={(e) => setFilterMonth(e.target.value)}
            className="border border-gray-300 rounded-lg px-2.5 py-1.5 text-sm text-[#1e2939] focus:outline-none"
          />
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="border border-gray-300 rounded-lg px-2.5 py-1.5 text-sm text-[#1e2939] focus:outline-none"
          >
            <option value="">All Status</option>
            <option value="present">Present</option>
            <option value="late">Late</option>
            <option value="absent">Absent</option>
            <option value="on_leave">On Leave</option>
            <option value="half_day">Half Day</option>
          </select>
          <button
            onClick={fetchRecords}
            className="px-3 py-1.5 bg-gray-100 text-gray-700 text-sm font-medium rounded-lg hover:bg-gray-200 transition-colors border border-gray-300"
          >
            Refresh
          </button>
          <button
            onClick={openAdd}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-gray-900 hover:bg-gray-800 text-white text-sm font-semibold rounded-lg transition-colors"
          >
            <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            Add Record
          </button>
        </div>
      </div>

      {message && !editRecord && !showAdd && (
        <div className={`px-5 py-2.5 text-xs font-medium ${
          message.type === 'success' ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'
        }`}>
          {message.text}
        </div>
      )}

      {loading ? (
        <div className="text-center py-12 text-sm text-gray-400">Loading...</div>
      ) : records.length === 0 ? (
        <div className="text-center py-12 text-sm text-gray-400">No records found.</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200">
                {['Employee', 'Date', 'Status', 'Check In', 'Check Out', 'Hours', 'Deduction', 'IP', ''].map((h) => (
                  <th key={h} className="text-left text-xs font-semibold text-gray-500 uppercase tracking-wide px-4 py-3 bg-gray-50">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {records.map((rec) => {
                const username = typeof rec.userId === 'object' ? rec.userId.username : rec.userId;
                return (
                  <tr key={rec._id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-4 py-3 font-medium text-gray-900">{username}</td>
                    <td className="px-4 py-3 text-gray-600">{fmtDate(rec.date)}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border ${STATUS_STYLES[rec.status] || ''}`}>
                        {rec.status.replace('_', ' ')}
                      </span>
                      {rec.isUnauthorizedAbsence && (
                        <span className="ml-1 text-xs text-red-500 font-semibold">Unauth.</span>
                      )}
                      {rec.adminCorrectionNote && (
                        <span className="ml-1 text-xs text-gray-400" title={rec.adminCorrectionNote}>✎</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-gray-700 font-mono text-xs">{fmt(rec.checkInTime)}</td>
                    <td className="px-4 py-3 text-gray-700 font-mono text-xs">{fmt(rec.checkOutTime)}</td>
                    <td className="px-4 py-3 text-gray-600 text-xs">
                      {rec.totalMinutesWorked !== null && rec.totalMinutesWorked !== undefined
                        ? `${Math.floor(rec.totalMinutesWorked / 60)}h ${rec.totalMinutesWorked % 60}m`
                        : '—'}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {rec.deductionType !== 'none' ? (
                        <span className="text-red-600 font-medium">
                          {rec.deductionType.replace('_', ' ')} (Rs. {rec.deductionAmount.toFixed(0)})
                        </span>
                      ) : rec.leaveAbsorbed ? (
                        <span className="text-blue-600">Leave used</span>
                      ) : (
                        <span className="text-gray-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-gray-400 text-xs font-mono">
                      {rec.checkInIp || '—'}
                    </td>
                    <td className="px-4 py-3">
                      <button
                        onClick={() => openEdit(rec)}
                        className="text-xs text-blue-600 hover:text-blue-800 font-medium"
                      >
                        Edit
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* ── Add new record modal ─────────────────────────────────────────── */}
      {showAdd && (
        <Modal title="Add Attendance Record" onClose={() => setShowAdd(false)}>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Employee <span className="text-red-500">*</span>
                </label>
                <select
                  value={addForm.userId}
                  onChange={(e) => setAddForm((f) => ({ ...f, userId: e.target.value }))}
                  className={INPUT}
                >
                  <option value="">Select employee...</option>
                  {users.map((u) => (
                    <option key={u.id} value={u.id}>{u.username}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Date <span className="text-red-500">*</span>
                </label>
                <input
                  type="date"
                  value={addForm.date}
                  onChange={(e) => setAddForm((f) => ({ ...f, date: e.target.value }))}
                  className={INPUT}
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Status <span className="text-red-500">*</span>
                </label>
                <select
                  value={addForm.status}
                  onChange={(e) => setAddForm((f) => ({ ...f, status: e.target.value }))}
                  className={INPUT}
                >
                  {ALL_STATUSES.map((s) => (
                    <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Check-in Time (PKT)
                </label>
                <input
                  type="time"
                  value={addForm.checkInTime}
                  onChange={(e) => setAddForm((f) => ({ ...f, checkInTime: e.target.value }))}
                  className={INPUT}
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Check-out Time (PKT)
                </label>
                <input
                  type="time"
                  value={addForm.checkOutTime}
                  onChange={(e) => setAddForm((f) => ({ ...f, checkOutTime: e.target.value }))}
                  className={INPUT}
                />
              </div>
            </div>

            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={addForm.isUnauthorizedAbsence}
                onChange={(e) => setAddForm((f) => ({ ...f, isUnauthorizedAbsence: e.target.checked }))}
                className="rounded"
              />
              <span className="text-xs text-gray-700">Unauthorized absence</span>
            </label>

            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                Reason / Note <span className="text-red-500">*</span>
              </label>
              <textarea
                value={addForm.reason}
                onChange={(e) => setAddForm((f) => ({ ...f, reason: e.target.value }))}
                rows={2}
                placeholder="e.g. Backdated entry for missing record on 2024-11-05"
                className={INPUT + ' resize-none'}
              />
            </div>

            {message && (
              <div className={`text-xs px-3 py-2 rounded-lg ${
                message.type === 'error' ? 'bg-red-50 text-red-700' : 'bg-green-50 text-green-700'
              }`}>
                {message.text}
              </div>
            )}

            <div className="flex gap-2 pt-1">
              <button
                onClick={saveAdd}
                disabled={saving}
                className="flex-1 py-2 bg-gray-900 hover:bg-gray-800 disabled:bg-gray-200 text-white text-sm font-semibold rounded-lg transition-colors"
              >
                {saving ? 'Saving...' : 'Add Record'}
              </button>
              <button
                onClick={() => setShowAdd(false)}
                className="px-4 py-2 border border-gray-300 text-sm font-medium rounded-lg hover:bg-gray-50"
              >
                Cancel
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* ── Edit / correction modal ──────────────────────────────────────── */}
      {editRecord && (
        <Modal
          title="Correct Attendance Record"
          subtitle={`${typeof editRecord.userId === 'object' ? editRecord.userId.username : editRecord.userId} · ${fmtDate(editRecord.date)}`}
          onClose={() => setEditRecord(null)}
        >
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">Status</label>
              <select
                value={editStatus}
                onChange={(e) => setEditStatus(e.target.value)}
                className={INPUT}
              >
                {ALL_STATUSES.map((s) => (
                  <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Check-in (PKT)</label>
                <input
                  type="datetime-local"
                  value={editCheckIn}
                  onChange={(e) => setEditCheckIn(e.target.value)}
                  className={INPUT}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Check-out (PKT)</label>
                <input
                  type="datetime-local"
                  value={editCheckOut}
                  onChange={(e) => setEditCheckOut(e.target.value)}
                  className={INPUT}
                />
              </div>
            </div>

            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={editUnauth}
                onChange={(e) => setEditUnauth(e.target.checked)}
                className="rounded"
              />
              <span className="text-xs text-gray-700">Unauthorized absence</span>
            </label>

            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                Reason for correction <span className="text-red-500">*</span>
              </label>
              <textarea
                value={correctionNote}
                onChange={(e) => setCorrectionNote(e.target.value)}
                rows={2}
                placeholder="Explain why this record is being corrected..."
                className={INPUT + ' resize-none'}
              />
            </div>

            {message && (
              <div className={`text-xs px-3 py-2 rounded-lg ${
                message.type === 'error' ? 'bg-red-50 text-red-700' : 'bg-green-50 text-green-700'
              }`}>
                {message.text}
              </div>
            )}

            <div className="flex gap-2 pt-1">
              <button
                onClick={saveCorrection}
                disabled={saving}
                className="flex-1 py-2 bg-gray-900 hover:bg-gray-800 disabled:bg-gray-200 text-white text-sm font-semibold rounded-lg transition-colors"
              >
                {saving ? 'Saving...' : 'Save Correction'}
              </button>
              <button
                onClick={() => setEditRecord(null)}
                className="px-4 py-2 border border-gray-300 text-sm font-medium rounded-lg hover:bg-gray-50"
              >
                Cancel
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

function Modal({
  title,
  subtitle,
  children,
  onClose,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6">
        <div className="flex items-start justify-between mb-4">
          <div>
            <h3 className="text-base font-semibold text-gray-900">{title}</h3>
            {subtitle && <p className="text-xs text-gray-500 mt-0.5">{subtitle}</p>}
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 ml-4 shrink-0">
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
