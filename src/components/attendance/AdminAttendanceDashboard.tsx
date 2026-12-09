'use client';

import { useState, useEffect } from 'react';
import AdminAttendanceTable from './AdminAttendanceTable';
import LeaveRequestPanel from './LeaveRequestPanel';
import MonthlySalarySummary from './MonthlySalarySummary';
import EmployeeManagementPanel from './EmployeeManagementPanel';
import OfficeSettingsPanel from './OfficeSettingsPanel';
import AdminAttendanceCalendar from './AdminAttendanceCalendar';

type AdminTab = 'overview' | 'attendance' | 'leaves' | 'payroll' | 'employees' | 'settings';

interface TodayStats {
  total: number;
  present: number;
  absent: number;
  late: number;
  onLeave: number;
}

export default function AdminAttendanceDashboard() {
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [stats, setStats] = useState<TodayStats>({ total: 0, present: 0, absent: 0, late: 0, onLeave: 0 });
  const [pendingLeaveCount, setPendingLeaveCount] = useState(0);

  useEffect(() => {
    const today = new Date().toISOString().split('T')[0];
    fetch(`/api/attendance?date=${today}&limit=200`)
      .then((r) => r.json())
      .then((d) => {
        if (!d.success) return;
        const recs: Array<{ status: string }> = d.records;
        setStats({
          total: recs.length,
          present: recs.filter((r) => r.status === 'present').length,
          absent: recs.filter((r) => r.status === 'absent').length,
          late: recs.filter((r) => r.status === 'late').length,
          onLeave: recs.filter((r) => r.status === 'on_leave').length,
        });
      });

    fetch('/api/leaves?status=pending')
      .then((r) => r.json())
      .then((d) => {
        if (d.success) setPendingLeaveCount(d.leaves.length);
      });
  }, []);

  const todayStr = new Date().toISOString().split('T')[0];

  const tabs: { id: AdminTab; label: string }[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'attendance', label: 'Attendance' },
    { id: 'leaves', label: `Leaves${pendingLeaveCount > 0 ? ` (${pendingLeaveCount})` : ''}` },
    { id: 'payroll', label: 'Payroll' },
    { id: 'employees', label: 'Employees' },
    { id: 'settings', label: 'Settings' },
  ];

  return (
    <div className="p-5 max-w-7xl mx-auto">
      {/* Page header */}
      <div className="mb-6">
        <div className="inline-flex items-center gap-2 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-600 mb-2">
          <span className="h-2 w-2 rounded-full bg-slate-400" />
          HR Management
        </div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Attendance &amp; Payroll
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Manage employee attendance, leaves, and monthly payroll.
        </p>
      </div>

      {/* Tab nav */}
      <div className="flex gap-1 bg-gray-100 rounded-xl p-1 mb-6 overflow-x-auto">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setActiveTab(t.id)}
            className={`flex-shrink-0 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              activeTab === t.id
                ? 'bg-white text-gray-900 shadow-sm'
                : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab content */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* KPI cards */}
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            {[
              { label: 'Records Today', value: stats.total, color: 'text-gray-900' },
              { label: 'Present', value: stats.present, color: 'text-green-700' },
              { label: 'Absent', value: stats.absent, color: 'text-red-700' },
              { label: 'Late', value: stats.late, color: 'text-amber-700' },
              { label: 'On Leave', value: stats.onLeave, color: 'text-blue-700' },
            ].map(({ label, value, color }) => (
              <div key={label} className="bg-white border border-gray-200 rounded-xl p-4 text-center">
                <div className={`text-2xl font-bold ${color}`}>{value}</div>
                <div className="text-xs text-gray-500 mt-1">{label}</div>
              </div>
            ))}
          </div>

          {pendingLeaveCount > 0 && (
            <div
              className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-center justify-between cursor-pointer hover:bg-amber-100 transition-colors"
              onClick={() => setActiveTab('leaves')}
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 bg-amber-500 rounded-full flex items-center justify-center text-white text-sm font-bold">
                  {pendingLeaveCount}
                </div>
                <div>
                  <div className="text-sm font-semibold text-amber-800">Pending Leave Requests</div>
                  <div className="text-xs text-amber-700">Click to review and approve/reject</div>
                </div>
              </div>
              <svg className="h-5 w-5 text-amber-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </svg>
            </div>
          )}

          <AdminAttendanceCalendar />
        </div>
      )}

      {activeTab === 'attendance' && <AdminAttendanceTable />}
      {activeTab === 'leaves' && <LeaveRequestPanel isAdmin />}
      {activeTab === 'payroll' && <MonthlySalarySummary isAdmin />}
      {activeTab === 'employees' && <EmployeeManagementPanel />}
      {activeTab === 'settings' && <OfficeSettingsPanel />}
    </div>
  );
}
