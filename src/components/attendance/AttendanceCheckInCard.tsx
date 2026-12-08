'use client';

import { AttendanceRecord } from '@/types/attendance';
import { useCallback, useEffect, useState } from 'react';

interface StatusData {
  today: string;
  record: AttendanceRecord | null;
  ipApproved: boolean;
  detectedIp: string | null;
  monthlyLateCount: number;
  remainingLeaveAllowance: number;
  officeSettings: {
    officeStartTime: string;
    officeEndTime: string;
    gracePeriodMinutes: number;
    timezone: string;
  };
}

function formatTime(isoString: string | null): string {
  if (!isoString) return '—';
  return new Date(isoString).toLocaleTimeString('en-PK', {
    timeZone: 'Asia/Karachi',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

function formatDuration(minutes: number | null): string {
  if (minutes === null || minutes === undefined) return '—';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h}h ${m}m`;
}

const statusColors: Record<string, string> = {
  present: 'bg-green-100 text-green-700 border-green-200',
  late: 'bg-amber-100 text-amber-700 border-amber-200',
  absent: 'bg-red-100 text-red-700 border-red-200',
  on_leave: 'bg-blue-100 text-blue-700 border-blue-200',
  half_day: 'bg-purple-100 text-purple-700 border-purple-200',
  holiday: 'bg-teal-100 text-teal-700 border-teal-200',
  weekend: 'bg-gray-100 text-gray-500 border-gray-200',
};

const statusLabels: Record<string, string> = {
  present: 'Present',
  late: 'Late',
  absent: 'Absent',
  on_leave: 'On Leave',
  half_day: 'Half Day',
  holiday: 'Holiday',
  weekend: 'Weekend',
};

export default function AttendanceCheckInCard() {
  const [status, setStatus] = useState<StatusData | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [message, setMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [currentTime, setCurrentTime] = useState('');

  const fetchStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/attendance/status');
      const data = await res.json();
      if (data.success) setStatus(data);
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStatus();
  }, [fetchStatus]);

  useEffect(() => {
    const tick = () => {
      setCurrentTime(
        new Date().toLocaleTimeString('en-PK', {
          timeZone: 'Asia/Karachi',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: true,
        })
      );
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  const handleCheckIn = async () => {
    setActionLoading(true);
    setMessage(null);
    try {
      const res = await fetch('/api/attendance/checkin', { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        setMessage({ text: data.message, type: 'success' });
        await fetchStatus();
      } else {
        setMessage({ text: data.error, type: 'error' });
      }
    } catch {
      setMessage({ text: 'Network error. Please try again.', type: 'error' });
    } finally {
      setActionLoading(false);
    }
  };

  const handleCheckOut = async () => {
    setActionLoading(true);
    setMessage(null);
    try {
      const res = await fetch('/api/attendance/checkout', { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        setMessage({ text: data.message, type: 'success' });
        await fetchStatus();
      } else {
        setMessage({ text: data.error, type: 'error' });
      }
    } catch {
      setMessage({ text: 'Network error. Please try again.', type: 'error' });
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-white border border-gray-200 rounded-xl p-6 animate-pulse">
        <div className="h-5 bg-gray-100 rounded w-1/3 mb-4" />
        <div className="h-16 bg-gray-100 rounded mb-4" />
        <div className="h-10 bg-gray-100 rounded" />
      </div>
    );
  }

  const record = status?.record;
  const checkedIn = !!record?.checkInTime;
  const checkedOut = !!record?.checkOutTime;
  const ipOk = status?.ipApproved ?? false;

  return (
    <div className="bg-white border border-gray-200 rounded-xl p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-5">
        <div>
          <h2 className="text-base font-semibold text-gray-900">Today&apos;s Attendance</h2>
          <p className="text-sm text-gray-500 mt-0.5">{status?.today}</p>
        </div>
        <div className="text-right">
          <div className="text-xl font-mono font-semibold text-gray-900">{currentTime}</div>
          <div className="text-xs text-gray-400">PKT (Asia/Karachi)</div>
        </div>
      </div>

      {/* Status badge */}
      {record && (
        <div className="mb-4">
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border ${
              statusColors[record.status] || 'bg-gray-100 text-gray-600 border-gray-200'
            }`}
          >
            <span className="h-1.5 w-1.5 rounded-full bg-current" />
            {statusLabels[record.status] || record.status}
          </span>
          {record.isLate && (
            <span className="ml-2 text-xs text-amber-600 font-medium">
              Monthly late #{record.monthlyLateCount}
            </span>
          )}
        </div>
      )}

      {/* Times */}
      <div className="grid grid-cols-2 gap-3 mb-5">
        <div className="bg-gray-50 rounded-lg p-3">
          <div className="text-xs text-gray-500 mb-1">Check In</div>
          <div className="text-sm font-semibold text-gray-900">
            {formatTime(record?.checkInTime || null)}
          </div>
          {record?.checkInIp && (
            <div className="text-xs text-gray-400 mt-0.5 truncate">{record.checkInIp}</div>
          )}
        </div>
        <div className="bg-gray-50 rounded-lg p-3">
          <div className="text-xs text-gray-500 mb-1">Check Out</div>
          <div className="text-sm font-semibold text-gray-900">
            {formatTime(record?.checkOutTime || null)}
          </div>
          {checkedIn && !checkedOut && (
            <div className="text-xs text-gray-400 mt-0.5">In progress</div>
          )}
        </div>
      </div>

      {/* Duration */}
      {record?.totalMinutesWorked !== null && record?.totalMinutesWorked !== undefined && (
        <div className="bg-green-50 rounded-lg px-3 py-2 mb-4 flex items-center justify-between">
          <span className="text-xs text-green-700">Time worked</span>
          <span className="text-sm font-semibold text-green-800">
            {formatDuration(record.totalMinutesWorked)}
          </span>
        </div>
      )}

      {/* Deduction info */}
      {record?.deductionType && record.deductionType !== 'none' && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mb-4">
          <div className="text-xs font-semibold text-amber-700">
            Deduction applied:{' '}
            {record.deductionType === 'hourly'
              ? '1-hour salary'
              : record.deductionType === 'half_day'
              ? 'Half-day salary'
              : 'Full-day salary'}
          </div>
          <div className="text-xs text-amber-600">
            PKR {record.deductionAmount.toFixed(2)}
          </div>
        </div>
      )}

      {record?.leaveAbsorbed && (
        <div className="bg-blue-50 border border-blue-200 rounded-lg px-3 py-2 mb-4">
          <div className="text-xs font-semibold text-blue-700">
            Monthly leave allowance used to absorb late deduction
          </div>
        </div>
      )}

      {/* IP warning */}
      {!ipOk && (
        <div className="bg-red-50 border border-red-200 rounded-lg px-3 py-2.5 mb-4">
          <div className="flex items-start gap-2">
            <svg className="h-4 w-4 text-red-500 shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <p className="text-xs text-red-700">
              Attendance can only be marked while connected to the office network. Please connect to the approved office Wi-Fi.
            </p>
          </div>
        </div>
      )}

      {/* Message */}
      {message && (
        <div
          className={`rounded-lg px-3 py-2.5 mb-4 text-xs font-medium ${
            message.type === 'success'
              ? 'bg-green-50 text-green-700 border border-green-200'
              : 'bg-red-50 text-red-700 border border-red-200'
          }`}
        >
          {message.text}
        </div>
      )}

      {/* Action buttons */}
      <div className="flex gap-3">
        {!checkedIn && (
          <button
            onClick={handleCheckIn}
            disabled={!ipOk || actionLoading}
            className="flex-1 flex items-center justify-center gap-2 py-2.5 px-4 bg-green-600 hover:bg-green-700 disabled:bg-gray-200 disabled:text-gray-400 disabled:cursor-not-allowed text-white text-sm font-semibold rounded-lg transition-colors"
          >
            {actionLoading ? (
              <svg className="animate-spin h-4 w-4" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
              </svg>
            ) : (
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 16l-4-4m0 0l4-4m-4 4h14" />
              </svg>
            )}
            Check In
          </button>
        )}

        {checkedIn && !checkedOut && (
          <button
            onClick={handleCheckOut}
            disabled={!ipOk || actionLoading}
            className="flex-1 flex items-center justify-center gap-2 py-2.5 px-4 bg-gray-900 hover:bg-gray-800 disabled:bg-gray-200 disabled:text-gray-400 disabled:cursor-not-allowed text-white text-sm font-semibold rounded-lg transition-colors"
          >
            {actionLoading ? (
              <svg className="animate-spin h-4 w-4" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
              </svg>
            ) : (
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7" />
              </svg>
            )}
            Check Out
          </button>
        )}

        {checkedIn && checkedOut && (
          <div className="flex-1 flex items-center justify-center gap-2 py-2.5 px-4 bg-green-50 text-green-700 text-sm font-semibold rounded-lg border border-green-200">
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
            Attendance complete
          </div>
        )}
      </div>

      {/* Stats footer */}
      <div className="mt-4 pt-4 border-t border-gray-100 grid grid-cols-2 gap-3">
        <div>
          <div className="text-xs text-gray-500">Monthly lates</div>
          <div className="text-sm font-semibold text-gray-900 mt-0.5">
            {status?.monthlyLateCount ?? 0}
          </div>
        </div>
        <div>
          <div className="text-xs text-gray-500">Leave balance</div>
          <div className="text-sm font-semibold text-gray-900 mt-0.5">
            {status?.remainingLeaveAllowance ?? 0} day
            {(status?.remainingLeaveAllowance ?? 0) !== 1 ? 's' : ''}
          </div>
        </div>
      </div>
    </div>
  );
}
