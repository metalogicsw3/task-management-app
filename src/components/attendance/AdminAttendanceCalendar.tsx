'use client';

import { useState, useEffect, useCallback } from 'react';
import { AttendanceRecord } from '@/types/attendance';

const MONTH_NAMES = [
  'January','February','March','April','May','June',
  'July','August','September','October','November','December',
];

const DAY_NAMES = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];

// Per-day aggregate colours for the calendar cell background
function dayCellStyle(records: AttendanceRecord[]): string {
  if (!records.length) return 'bg-gray-50 text-gray-400';
  const hasLate    = records.some(r => r.status === 'late');
  const hasAbsent  = records.some(r => r.status === 'absent');
  const allPresent = records.every(r => r.status === 'present' || r.status === 'late' || r.status === 'on_leave' || r.status === 'half_day');
  if (hasAbsent)   return 'bg-red-400 text-white';
  if (hasLate)     return 'bg-amber-400 text-white';
  if (allPresent)  return 'bg-green-500 text-white';
  return 'bg-gray-100 text-gray-700';
}

function fmt(isoStr: string | null): string {
  if (!isoStr) return '—';
  return new Date(isoStr).toLocaleTimeString('en-PK', {
    timeZone: 'Asia/Karachi', hour: '2-digit', minute: '2-digit', hour12: true,
  });
}

function statusBadge(status: string, isLate: boolean): string {
  if (isLate)              return 'bg-amber-50 text-amber-700 border-amber-200';
  if (status === 'present') return 'bg-green-50 text-green-700 border-green-200';
  if (status === 'absent')  return 'bg-red-50 text-red-700 border-red-200';
  if (status === 'on_leave')return 'bg-blue-50 text-blue-700 border-blue-200';
  if (status === 'half_day')return 'bg-purple-50 text-purple-700 border-purple-200';
  return 'bg-gray-50 text-gray-600 border-gray-200';
}

function statusLabel(status: string, isLate: boolean): string {
  if (isLate) return 'Late';
  return status.replace('_', ' ').replace(/\b\w/g, c => c.toUpperCase());
}

export default function AdminAttendanceCalendar() {
  const now = new Date();
  const [year, setYear]   = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);

  // All records for the visible month (all employees)
  const [records, setRecords]   = useState<AttendanceRecord[]>([]);
  const [loading, setLoading]   = useState(false);

  // Selected day modal
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [dayRecords, setDayRecords]     = useState<AttendanceRecord[]>([]);
  const [dayLoading, setDayLoading]     = useState(false);

  const fetchMonth = useCallback(async () => {
    setLoading(true);
    try {
      const monthStr = `${year}-${String(month).padStart(2, '0')}`;
      const res  = await fetch(`/api/attendance?month=${monthStr}&limit=500`);
      const data = await res.json();
      if (data.success) setRecords(data.records);
    } catch { /* silent */ }
    finally  { setLoading(false); }
  }, [year, month]);

  useEffect(() => { fetchMonth(); }, [fetchMonth]);

  // Build a map: dateStr → AttendanceRecord[]
  const dateMap = new Map<string, AttendanceRecord[]>();
  for (const r of records) {
    const d   = new Date(r.date);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    if (!dateMap.has(key)) dateMap.set(key, []);
    dateMap.get(key)!.push(r);
  }

  const openDay = async (dateStr: string) => {
    setSelectedDate(dateStr);
    setDayLoading(true);
    try {
      const res  = await fetch(`/api/attendance?date=${dateStr}&limit=200`);
      const data = await res.json();
      if (data.success) setDayRecords(data.records);
    } catch { setDayRecords([]); }
    finally  { setDayLoading(false); }
  };

  // Calendar grid
  const firstDay   = new Date(year, month - 1, 1).getDay();
  const daysInMonth = new Date(year, month, 0).getDate();
  const cells: (number | null)[] = [
    ...Array(firstDay).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  const prevMonth = () => { if (month === 1) { setMonth(12); setYear(y => y - 1); } else setMonth(m => m - 1); };
  const nextMonth = () => { if (month === 12) { setMonth(1); setYear(y => y + 1); } else setMonth(m => m + 1); };

  return (
    <>
      <div className="bg-white border border-gray-200 rounded-xl p-5">
        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-base font-semibold text-gray-900">Monthly Calendar</h2>
            <p className="text-xs text-gray-500 mt-0.5">Click any day to see all employees</p>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={prevMonth} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500">
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
            </button>
            <span className="text-sm font-medium text-gray-900 w-36 text-center">
              {MONTH_NAMES[month - 1]} {year}
            </span>
            <button onClick={nextMonth} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500">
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
              {DAY_NAMES.map(d => (
                <div key={d} className="text-center text-xs font-medium text-gray-400 py-1">{d}</div>
              ))}
            </div>

            {/* Cells */}
            <div className="grid grid-cols-7 gap-1">
              {cells.map((day, idx) => {
                if (!day) return <div key={`e-${idx}`} />;

                const pad      = (n: number) => String(n).padStart(2, '0');
                const dateStr  = `${year}-${pad(month)}-${pad(day)}`;
                const recs     = dateMap.get(dateStr) || [];
                const isToday  = now.getFullYear() === year && now.getMonth() + 1 === month && now.getDate() === day;

                // Mini summary for tooltip
                const present = recs.filter(r => r.status === 'present').length;
                const late    = recs.filter(r => r.status === 'late').length;
                const absent  = recs.filter(r => r.status === 'absent').length;

                return (
                  <button
                    key={day}
                    onClick={() => openDay(dateStr)}
                    title={recs.length ? `${present} present · ${late} late · ${absent} absent — click to view` : 'No records'}
                    className={`relative flex flex-col items-center justify-center rounded-lg aspect-square text-xs font-medium
                      transition-all hover:scale-105 hover:shadow-md cursor-pointer
                      ${recs.length ? dayCellStyle(recs) : 'bg-gray-50 text-gray-300 hover:bg-gray-100 hover:text-gray-500'}
                      ${isToday ? 'ring-2 ring-offset-1 ring-blue-500' : ''}
                    `}
                  >
                    <span className="text-[11px] font-semibold">{day}</span>
                    {recs.length > 0 && (
                      <span className="text-[9px] font-bold leading-none opacity-90">{recs.length}</span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Legend */}
            <div className="flex flex-wrap gap-3 mt-4 pt-3 border-t border-gray-100">
              {[
                { color: 'bg-green-500', label: 'All present' },
                { color: 'bg-amber-400', label: 'Has late arrivals' },
                { color: 'bg-red-400',   label: 'Has absences' },
              ].map(({ color, label }) => (
                <div key={label} className="flex items-center gap-1.5">
                  <span className={`w-3 h-3 rounded-sm ${color}`} />
                  <span className="text-xs text-gray-500">{label}</span>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Day detail modal */}
      {selectedDate && (
        <DayDetailModal
          date={selectedDate}
          records={dayRecords}
          loading={dayLoading}
          onClose={() => setSelectedDate(null)}
        />
      )}
    </>
  );
}

function DayDetailModal({
  date, records, loading, onClose,
}: {
  date: string;
  records: AttendanceRecord[];
  loading: boolean;
  onClose: () => void;
}) {
  const [day, monthNum, yearNum] = (() => {
    const d = new Date(`${date}T00:00:00+05:00`);
    return [d.getDate(), d.getMonth() + 1, d.getFullYear()];
  })();

  const formatted = new Date(`${date}T00:00:00+05:00`).toLocaleDateString('en-PK', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  });

  // Sort: late first, then present, then others
  const sorted = [...records].sort((a, b) => {
    const order = (r: AttendanceRecord) => r.isLate ? 0 : r.status === 'present' ? 1 : 2;
    return order(a) - order(b);
  });

  const present = records.filter(r => r.status === 'present').length;
  const late    = records.filter(r => r.isLate).length;
  const absent  = records.filter(r => r.status === 'absent').length;
  const onLeave = records.filter(r => r.status === 'on_leave').length;

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[85vh] flex flex-col">
        {/* Modal header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
          <div>
            <h2 className="text-base font-semibold text-gray-900">{formatted}</h2>
            <div className="flex items-center gap-3 mt-1">
              <Pill color="green"  label={`${present} Present`} />
              <Pill color="amber"  label={`${late} Late`} />
              <Pill color="red"    label={`${absent} Absent`} />
              <Pill color="blue"   label={`${onLeave} On Leave`} />
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto flex-1 p-4">
          {loading ? (
            <div className="flex items-center justify-center py-16">
              <svg className="animate-spin h-6 w-6 text-gray-400" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
              </svg>
            </div>
          ) : sorted.length === 0 ? (
            <div className="text-center py-16 text-sm text-gray-400">No attendance records for this day.</div>
          ) : (
            <div className="space-y-2">
              {sorted.map((rec) => {
                const username = typeof rec.userId === 'object' ? rec.userId.username : String(rec.userId);
                const workedMin = rec.totalMinutesWorked;
                return (
                  <div
                    key={rec._id}
                    className={`flex items-center gap-4 px-4 py-3 rounded-xl border ${
                      rec.isLate
                        ? 'bg-amber-50 border-amber-100'
                        : rec.status === 'absent'
                        ? 'bg-red-50 border-red-100'
                        : rec.status === 'on_leave'
                        ? 'bg-blue-50 border-blue-100'
                        : 'bg-gray-50 border-gray-100'
                    }`}
                  >
                    {/* Avatar */}
                    <div className="w-8 h-8 rounded-full bg-gray-200 flex items-center justify-center shrink-0">
                      <span className="text-xs font-semibold text-gray-600">
                        {username.charAt(0).toUpperCase()}
                      </span>
                    </div>

                    {/* Name + status */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-semibold text-gray-900 truncate">{username}</span>
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border ${statusBadge(rec.status, rec.isLate)}`}>
                          {statusLabel(rec.status, rec.isLate)}
                        </span>
                        {rec.isLate && rec.deductionType !== 'none' && (
                          <span className="text-xs text-red-500 font-medium">
                            – Rs. {rec.deductionAmount.toFixed(0)} deducted
                          </span>
                        )}
                        {rec.isLate && rec.deductionType === 'none' && (
                          <span className="text-xs text-green-600 font-medium">
                            {rec.leaveAbsorbed ? 'leave used' : 'free allowance'}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Times */}
                    <div className="text-right shrink-0">
                      <div className="flex items-center gap-3 text-xs">
                        <div>
                          <div className="text-gray-400 leading-tight">In</div>
                          <div className={`font-mono font-semibold leading-tight ${rec.isLate ? 'text-amber-700' : 'text-gray-900'}`}>
                            {fmt(rec.checkInTime)}
                          </div>
                        </div>
                        <div>
                          <div className="text-gray-400 leading-tight">Out</div>
                          <div className="font-mono font-semibold text-gray-900 leading-tight">
                            {fmt(rec.checkOutTime)}
                          </div>
                        </div>
                        {workedMin !== null && workedMin !== undefined && (
                          <div>
                            <div className="text-gray-400 leading-tight">Hours</div>
                            <div className="font-semibold text-gray-900 leading-tight">
                              {Math.floor(workedMin / 60)}h {workedMin % 60}m
                            </div>
                          </div>
                        )}
                      </div>
                      {rec.checkInIp && (
                        <div className="text-[10px] text-gray-400 mt-1 font-mono">{rec.checkInIp}</div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Pill({ color, label }: { color: string; label: string }) {
  const styles: Record<string, string> = {
    green: 'bg-green-100 text-green-700',
    amber: 'bg-amber-100 text-amber-700',
    red:   'bg-red-100 text-red-700',
    blue:  'bg-blue-100 text-blue-700',
  };
  return (
    <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${styles[color] || ''}`}>
      {label}
    </span>
  );
}
