'use client';

import { EmployeeProfile } from '@/types/attendance';
import { useCallback, useEffect, useState } from 'react';

interface TeamUser {
  id: string;
  username: string;
  email: string;
  role: string;
}

/** Merge a team user with their employee profile (if one exists). */
interface TeamRow {
  user: TeamUser;
  profile: EmployeeProfile | null;
}

export default function EmployeeManagementPanel() {
  const [rows, setRows] = useState<TeamRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [saving, setSaving] = useState(false);

  // Which row is being edited / onboarded
  const [editRow, setEditRow] = useState<TeamRow | null>(null);
  const [editForm, setEditForm] = useState({
    monthlySalary: '',
    designation: '',
    department: '',
    joiningDate: '',
    isActive: true,
  });

  // Warning modal
  const [warningTarget, setWarningTarget] = useState<EmployeeProfile | null>(null);
  const [warningForm, setWarningForm] = useState({ reason: '', date: '' });

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const [usersRes, employeesRes] = await Promise.all([
        fetch('/api/users'),
        fetch('/api/employees'),
      ]);
      const usersData = await usersRes.json();
      const employeesData = await employeesRes.json();

      const users: TeamUser[] = usersData.success ? usersData.users : [];
      const profiles: EmployeeProfile[] = employeesData.success
        ? employeesData.employees
        : [];

      // Build a map: userId → profile
      const profileMap = new Map<string, EmployeeProfile>();
      for (const p of profiles) {
        if (!p.userId) continue; // user account was deleted
        const uid = typeof p.userId === 'object' ? p.userId._id : p.userId;
        profileMap.set(uid, p);
      }

      // Only show team members (not admins) — admins manage, they don't clock in
      const teamRows: TeamRow[] = users
        .filter((u) => u.role !== 'admin')
        .map((u) => ({ user: u, profile: profileMap.get(u.id) ?? null }));

      setRows(teamRows);
    } catch {
      setMessage({ text: 'Failed to load team data.', type: 'error' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  const openEdit = (row: TeamRow) => {
    setEditRow(row);
    setEditForm({
      monthlySalary: row.profile ? String(row.profile.monthlySalary) : '',
      designation: row.profile?.designation ?? '',
      department: row.profile?.department ?? '',
      joiningDate: row.profile?.joiningDate ? row.profile.joiningDate.split('T')[0] : '',
      isActive: row.profile?.isActive ?? true,
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editRow) return;
    setSaving(true);
    setMessage(null);

    const salary = parseFloat(editForm.monthlySalary);
    if (isNaN(salary) || salary < 0) {
      setMessage({ text: 'Please enter a valid monthly salary.', type: 'error' });
      setSaving(false);
      return;
    }

    try {
      if (editRow.profile) {
        // Update existing profile
        const res = await fetch(`/api/employees/${editRow.profile._id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...editForm, monthlySalary: salary }),
        });
        const data = await res.json();
        if (!data.success) throw new Error(data.error);
      } else {
        // Create new profile for this team member
        const res = await fetch('/api/employees', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId: editRow.user.id,
            monthlySalary: salary,
            designation: editForm.designation,
            department: editForm.department,
            joiningDate: editForm.joiningDate || undefined,
          }),
        });
        const data = await res.json();
        if (!data.success) throw new Error(data.error);
      }

      setMessage({ text: 'Saved successfully.', type: 'success' });
      setEditRow(null);
      await fetchAll();
    } catch (err) {
      setMessage({ text: err instanceof Error ? err.message : 'Save failed.', type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const issueWarning = async () => {
    if (!warningTarget || !warningForm.reason.trim()) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/employees/${warningTarget._id}/warnings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(warningForm),
      });
      const data = await res.json();
      if (data.success) {
        setMessage({ text: 'Warning issued.', type: 'success' });
        setWarningTarget(null);
        setWarningForm({ reason: '', date: '' });
        await fetchAll();
      } else {
        setMessage({ text: data.error, type: 'error' });
      }
    } catch {
      setMessage({ text: 'Network error.', type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const configured = rows.filter((r) => r.profile).length;

  return (
    <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-4 border-b border-gray-200">
        <div>
          <h2 className="text-base font-semibold text-gray-900">
            Team Members
          </h2>
          <p className="text-xs text-gray-500 mt-0.5">
            {configured} of {rows.length} configured for attendance
          </p>
        </div>
        <button
          onClick={fetchAll}
          className="p-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
          title="Refresh"
        >
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
          </svg>
        </button>
      </div>

      {message && (
        <div className={`px-5 py-2.5 text-xs font-medium border-b ${
          message.type === 'success'
            ? 'bg-green-50 text-green-700 border-green-100'
            : 'bg-red-50 text-red-700 border-red-100'
        }`}>
          {message.text}
        </div>
      )}

      {loading ? (
        <div className="text-center py-12 text-sm text-gray-400">Loading team...</div>
      ) : rows.length === 0 ? (
        <div className="text-center py-12">
          <p className="text-sm text-gray-400">No team members found.</p>
          <p className="text-xs text-gray-400 mt-1">Add team members from the Team tab first.</p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 bg-gray-50">
                {['Member', 'Designation', 'Salary / mo', 'Status', 'Warnings', ''].map((h) => (
                  <th
                    key={h}
                    className="text-left text-xs font-semibold text-gray-500 uppercase tracking-wide px-4 py-3"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {rows.map(({ user, profile }) => (
                <tr key={user.id} className="hover:bg-gray-50 transition-colors">
                  {/* Member */}
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-7 h-7 rounded-full bg-gray-200 flex items-center justify-center shrink-0">
                        <span className="text-xs font-semibold text-gray-600">
                          {user.username.charAt(0).toUpperCase()}
                        </span>
                      </div>
                      <div>
                        <div className="font-medium text-gray-900">{user.username}</div>
                        <div className="text-xs text-gray-400">{user.email}</div>
                      </div>
                    </div>
                  </td>

                  {/* Designation */}
                  <td className="px-4 py-3 text-xs text-gray-600">
                    {profile ? (
                      <>
                        <div>{profile.designation || <span className="text-gray-400">—</span>}</div>
                        {profile.department && (
                          <div className="text-gray-400">{profile.department}</div>
                        )}
                      </>
                    ) : (
                      <span className="text-amber-500 font-medium">Not configured</span>
                    )}
                  </td>

                  {/* Salary */}
                  <td className="px-4 py-3">
                    {profile ? (
                      <span className="font-semibold text-gray-900">
                        Rs. {profile.monthlySalary.toLocaleString('en-PK')}
                      </span>
                    ) : (
                      <span className="text-gray-300">—</span>
                    )}
                  </td>

                  {/* Status */}
                  <td className="px-4 py-3">
                    {profile ? (
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border ${
                        profile.isActive
                          ? 'bg-green-50 text-green-700 border-green-200'
                          : 'bg-gray-100 text-gray-500 border-gray-200'
                      }`}>
                        {profile.isActive ? 'Active' : 'Inactive'}
                      </span>
                    ) : (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border bg-amber-50 text-amber-600 border-amber-200">
                        Setup needed
                      </span>
                    )}
                  </td>

                  {/* Warnings */}
                  <td className="px-4 py-3 text-xs">
                    {profile && profile.warnings.length > 0 ? (
                      <span className="font-semibold text-amber-600">
                        {profile.warnings.length} warning{profile.warnings.length !== 1 ? 's' : ''}
                      </span>
                    ) : (
                      <span className="text-gray-300">—</span>
                    )}
                  </td>

                  {/* Actions */}
                  <td className="px-4 py-3">
                    <div className="flex gap-2 justify-end">
                      <button
                        onClick={() => openEdit({ user, profile })}
                        className="text-xs text-blue-600 hover:text-blue-800 font-medium"
                      >
                        {profile ? 'Edit' : 'Set up'}
                      </button>
                      {profile && (
                        <button
                          onClick={() => setWarningTarget(profile)}
                          className="text-xs text-amber-600 hover:text-amber-800 font-medium"
                        >
                          Warn
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Edit / Setup modal */}
      {editRow && (
        <Modal
          title={editRow.profile ? `Edit — ${editRow.user.username}` : `Set up — ${editRow.user.username}`}
          onClose={() => setEditRow(null)}
        >
          <form onSubmit={handleSave} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Monthly Salary (PKR) *">
                <input
                  type="number"
                  min={0}
                  required
                  value={editForm.monthlySalary}
                  onChange={(e) => setEditForm((f) => ({ ...f, monthlySalary: e.target.value }))}
                  placeholder="e.g. 60000"
                  className={INPUT}
                />
              </Field>
              <Field label="Designation">
                <input
                  type="text"
                  value={editForm.designation}
                  onChange={(e) => setEditForm((f) => ({ ...f, designation: e.target.value }))}
                  placeholder="e.g. Developer"
                  className={INPUT}
                />
              </Field>
              <Field label="Department">
                <input
                  type="text"
                  value={editForm.department}
                  onChange={(e) => setEditForm((f) => ({ ...f, department: e.target.value }))}
                  placeholder="e.g. Engineering"
                  className={INPUT}
                />
              </Field>
              <Field label="Joining Date">
                <input
                  type="date"
                  value={editForm.joiningDate}
                  onChange={(e) => setEditForm((f) => ({ ...f, joiningDate: e.target.value }))}
                  className={INPUT}
                />
              </Field>
            </div>

            {editRow.profile && (
              <label className="flex items-center gap-2 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={editForm.isActive}
                  onChange={(e) => setEditForm((f) => ({ ...f, isActive: e.target.checked }))}
                  className="rounded"
                />
                <span className="text-sm text-gray-700">Active employee</span>
              </label>
            )}

            <div className="flex gap-2 pt-2">
              <button
                type="submit"
                disabled={saving}
                className="flex-1 py-2 bg-gray-900 text-white text-sm font-semibold rounded-lg hover:bg-gray-800 disabled:bg-gray-200 transition-colors"
              >
                {saving ? 'Saving…' : editRow.profile ? 'Save Changes' : 'Create Profile'}
              </button>
              <button
                type="button"
                onClick={() => setEditRow(null)}
                className="px-4 py-2 border border-gray-300 text-sm rounded-lg hover:bg-gray-50"
              >
                Cancel
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Warning modal */}
      {warningTarget && (
        <Modal title="Issue Warning" onClose={() => setWarningTarget(null)}>
          <div className="space-y-3">
            <Field label="Warning Date">
              <input
                type="date"
                value={warningForm.date}
                onChange={(e) => setWarningForm((f) => ({ ...f, date: e.target.value }))}
                className={INPUT}
              />
            </Field>
            <Field label="Reason *">
              <textarea
                rows={3}
                value={warningForm.reason}
                required
                onChange={(e) => setWarningForm((f) => ({ ...f, reason: e.target.value }))}
                className={INPUT + ' resize-none'}
                placeholder="Describe the reason for this warning…"
              />
            </Field>
            <div className="flex gap-2">
              <button
                onClick={issueWarning}
                disabled={saving || !warningForm.reason.trim()}
                className="flex-1 py-2 bg-amber-600 hover:bg-amber-700 disabled:bg-gray-200 text-white text-sm font-semibold rounded-lg transition-colors"
              >
                {saving ? 'Issuing…' : 'Issue Warning'}
              </button>
              <button
                onClick={() => setWarningTarget(null)}
                className="px-4 py-2 border border-gray-300 text-sm rounded-lg hover:bg-gray-50"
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

const INPUT =
  'w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500';

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-xs font-medium text-gray-700 mb-1">{label}</label>
      {children}
    </div>
  );
}

function Modal({
  title,
  children,
  onClose,
}: {
  title: string;
  children: React.ReactNode;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base font-semibold text-gray-900">{title}</h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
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
