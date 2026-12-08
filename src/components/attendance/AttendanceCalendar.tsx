'use client';

import { useState, useEffect } from 'react';
import { AttendanceRecord } from '@/types/attendance';

interface Props {
  userId?: string; // if omitted, shows current user
}

const STATUS_STYLES: Record<string, string> = {
  present: 'bg-green-500 text-white',
  late: 'bg-amber-400 text-white',
  absent: 'bg-red-400 text-white',
  on_leave: 'bg-blue-400 text-white',
  half_day: 'bg-purple-400 text-white',
  holiday: 'bg-teal-400 text-white',
  weekend: 'bg-gray-100 text-gray-400',
};

const STATUS_LABELS: Record<string, string> = {
  present: 'P',
  late: 'L',
  absent: 'A',
  on_leave: 'OL',
  half_day: 'HD',
  holiday: 'H',
  weekend: '',
};

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export default function AttendanceCalendar({ userId }: Props) {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const fetchRecords = async () => {
      setLoading(true);
      try {
        const monthStr = `${year}-${String(month).padStart(2, '0')}`;
        const url = `/api/attendance?month=${monthStr}${userId ? `&userId=${userId}` : ''}`;
        const res = await fetch(url);
        const data = await res.json();
        if (data.success) setRecords(data.records);
      } catch {
        // silent
      } finally {
        setLoading(false);
      }
    };
    fetchRecords();
  }, [year, month, userId]);

  // Build a map of dateStr → record
  const recordMap = new Map<string, AttendanceRecord>();
  for (const r of records) {
    const d = new Date(r.date);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    recordMap.set(key, r);
  }

  // Build calendar grid
  const firstDay = new Date(year, month - 1, 1).getDay(); // 0=Sun
  const daysInMonth = new Date(year, month, 0).getDate();

  const cells: (number | null)[] = [
    ...Array(firstDay).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  const prevMonth = () => {
    if (month === 1) { setMonth(12); setYear(y => y - 1); }
    else setMonth(m => m - 1);
  };

  const nextMonth = () => {
    if (month === 12) { setMonth(1); setYear(y => y + 1); }
    else setMonth(m => m + 1);
  };

  // Stats
  const stats = records.reduce(
    (acc, r) => {
      if (r.status === 'present') acc.present++;
      else if (r.status === 'late') acc.late++;
      else if (r.status === 'absent') acc.absent++;
      else if (r.status === 'on_leave') acc.onLeave++;
      return acc;
    },
    { present: 0, late: 0, absent: 0, onLeave: 0 }
  );

  return (
    <div className="bg-white border border-gray-200 rounded-xl p-5">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-base font-semibold text-gray-900">Monthly Calendar</h2>
        <div className="flex items-center gap-2">
          <button
            onClick={prevMonth}
            className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500"
          >
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
          </button>
          <span className="text-sm font-medium text-gray-900 w-36 text-center">
            {MONTH_NAMES[month - 1]} {year}
          </span>
          <button
            onClick={nextMonth}
            className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500"
          >
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
            </svg>
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <svg className="animate-spin h-6 w-6 text-gray-400" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
          </svg>
        </div>
      ) : (
        <>
          {/* Day headers */}
          <div className="grid grid-cols-7 mb-1">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
              <div key={d} className="text-center text-xs font-medium text-gray-400 py-1">
                {d}
              </div>
            ))}
          </div>

          {/* Calendar cells */}
          <div className="grid grid-cols-7 gap-1">
            {cells.map((day, idx) => {
              if (!day) return <div key={`empty-${idx}`} />;

              const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
              const rec = recordMap.get(dateStr);
              const today = new Date();
              const isToday =
                today.getFullYear() === year &&
                today.getMonth() + 1 === month &&
                today.getDate() === day;

              return (
                <div
                  key={day}
                  title={rec ? rec.status.replace('_', ' ') : ''}
                  className={`relative flex flex-col items-center justify-center rounded-lg aspect-square text-xs font-medium
                    ${rec ? STATUS_STYLES[rec.status] || 'bg-gray-50 text-gray-600' : 'bg-gray-50 text-gray-400'}
                    ${isToday ? 'ring-2 ring-offset-1 ring-blue-500' : ''}
                  `}
                >
                  <span className="text-[11px] font-semibold">{day}</span>
                  {rec && (
                    <span className="text-[9px] font-bold leading-none opacity-90">
                      {STATUS_LABELS[rec.status]}
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          {/* Legend */}
          <div className="flex flex-wrap gap-3 mt-4 pt-3 border-t border-gray-100">
            {[
              { key: 'present', label: 'Present' },
              { key: 'late', label: 'Late' },
              { key: 'absent', label: 'Absent' },
              { key: 'on_leave', label: 'On Leave' },
              { key: 'half_day', label: 'Half Day' },
            ].map(({ key, label }) => (
              <div key={key} className="flex items-center gap-1.5">
                <span className={`w-3 h-3 rounded-sm ${STATUS_STYLES[key]}`} />
                <span className="text-xs text-gray-500">{label}</span>
              </div>
            ))}
          </div>

          {/* Monthly stats */}
          <div className="grid grid-cols-4 gap-2 mt-4 pt-3 border-t border-gray-100">
            {[
              { label: 'Present', value: stats.present, color: 'text-green-700' },
              { label: 'Late', value: stats.late, color: 'text-amber-700' },
              { label: 'Absent', value: stats.absent, color: 'text-red-700' },
              { label: 'On Leave', value: stats.onLeave, color: 'text-blue-700' },
            ].map(({ label, value, color }) => (
              <div key={label} className="text-center">
                <div className={`text-lg font-bold ${color}`}>{value}</div>
                <div className="text-xs text-gray-500">{label}</div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
