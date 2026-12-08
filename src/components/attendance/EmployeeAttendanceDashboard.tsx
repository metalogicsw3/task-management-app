'use client';

import { useState } from 'react';
import AttendanceCheckInCard from './AttendanceCheckInCard';
import AttendanceCalendar from './AttendanceCalendar';
import LeaveRequestPanel from './LeaveRequestPanel';
import MonthlySalarySummary from './MonthlySalarySummary';

type Tab = 'today' | 'history' | 'leaves' | 'salary';

export default function EmployeeAttendanceDashboard() {
  const [activeTab, setActiveTab] = useState<Tab>('today');

  const tabs: { id: Tab; label: string }[] = [
    { id: 'today', label: "Today" },
    { id: 'history', label: 'History' },
    { id: 'leaves', label: 'Leaves' },
    { id: 'salary', label: 'Salary' },
  ];

  return (
    <div className="p-5 max-w-3xl mx-auto">
      {/* Header */}
      <div className="mb-6">
        <div className="inline-flex items-center gap-2 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-600 mb-2">
          <span className="h-2 w-2 rounded-full bg-slate-400" />
          My Attendance
        </div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Attendance &amp; Payroll
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Track your attendance, leaves, and monthly salary.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-gray-100 rounded-xl p-1 mb-6">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setActiveTab(t.id)}
            className={`flex-1 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              activeTab === t.id
                ? 'bg-white text-gray-900 shadow-sm'
                : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {activeTab === 'today' && (
        <div className="space-y-5">
          <AttendanceCheckInCard />
        </div>
      )}

      {activeTab === 'history' && (
        <div className="space-y-5">
          <AttendanceCalendar />
        </div>
      )}

      {activeTab === 'leaves' && (
        <LeaveRequestPanel />
      )}

      {activeTab === 'salary' && (
        <MonthlySalarySummary />
      )}
    </div>
  );
}
