'use client';

import { OfficeSettings } from '@/types/attendance';
import { useEffect, useState } from 'react';
import { OFFICE_DEVICE_MARKER } from './OfficeDeviceHeartbeat';

interface OfficeDeviceStatus {
  registered: boolean;
  officeDeviceIp: string | null;
  officeDeviceLastSeenAt: string | null;
  isThisDevice: boolean;
  detectedIp: string | null;
}

const fmtDateTime = (iso: string) =>
  new Date(iso).toLocaleString('en-PK', { timeZone: 'Asia/Karachi', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: true });

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function OfficeSettingsPanel() {
  const [_settings, setSettings] = useState<OfficeSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [form, setForm] = useState<Partial<OfficeSettings>>({});
  const [newIp, setNewIp] = useState('');
  const [device, setDevice] = useState<OfficeDeviceStatus | null>(null);
  const [deviceBusy, setDeviceBusy] = useState(false);

  useEffect(() => {
    fetch('/api/office-settings')
      .then((r) => r.json())
      .then((d) => {
        if (d.success) {
          setSettings(d.settings);
          setForm(d.settings);
        }
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    fetch('/api/office-settings/office-device')
      .then((r) => r.json())
      .then((d) => { if (d.success) setDevice(d); })
      .catch(() => {});
  }, []);

  const changeOfficeDevice = async (method: 'POST' | 'DELETE') => {
    if (method === 'POST' && device?.registered && !device.isThisDevice &&
      !confirm('Another computer is the office computer. Use this computer instead?')) return;
    if (method === 'DELETE' && !confirm('Stop using the office computer? Its IP will no longer be approved.')) return;
    setDeviceBusy(true);
    setMessage(null);
    try {
      const res = await fetch('/api/office-settings/office-device', { method });
      const data = await res.json();
      if (!data.success) throw new Error(data.error);
      setDevice(data);
      if (method === 'POST') localStorage.setItem(OFFICE_DEVICE_MARKER, '1');
      else localStorage.removeItem(OFFICE_DEVICE_MARKER);
      setMessage({
        text: method === 'POST' ? 'This computer is now the office computer.' : 'Office computer removed.',
        type: 'success',
      });
    } catch (err) {
      setMessage({ text: err instanceof Error ? err.message : 'Network error.', type: 'error' });
    } finally {
      setDeviceBusy(false);
    }
  };

  const addCurrentIp = () => {
    const ip = device?.detectedIp;
    if (!ip) return;
    const existing = form.approvedIPs || [];
    if (!existing.includes(ip)) setForm((f) => ({ ...f, approvedIPs: [...existing, ip] }));
  };

  const save = async () => {
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch('/api/office-settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (data.success) {
        setSettings(data.settings);
        setForm(data.settings);
        setMessage({ text: 'Settings saved.', type: 'success' });
      } else {
        setMessage({ text: data.error, type: 'error' });
      }
    } catch {
      setMessage({ text: 'Network error.', type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const toggleDay = (day: number) => {
    const days = [...(form.workingDays || [])];
    const idx = days.indexOf(day);
    if (idx >= 0) days.splice(idx, 1);
    else days.push(day);
    setForm((f) => ({ ...f, workingDays: days.sort() }));
  };

  const addIp = () => {
    const ip = newIp.trim();
    if (!ip) return;
    const existing = form.approvedIPs || [];
    if (!existing.includes(ip)) {
      setForm((f) => ({ ...f, approvedIPs: [...existing, ip] }));
    }
    setNewIp('');
  };

  const removeIp = (ip: string) => {
    setForm((f) => ({ ...f, approvedIPs: (f.approvedIPs || []).filter((x) => x !== ip) }));
  };

  if (loading) {
    return (
      <div className="bg-white border border-gray-200 rounded-xl p-6 animate-pulse">
        <div className="h-5 bg-gray-100 rounded w-1/4 mb-6" />
        {[...Array(6)].map((_, i) => (
          <div key={i} className="h-9 bg-gray-100 rounded mb-3" />
        ))}
      </div>
    );
  }

  if (!form) return null;

  return (
    <div className="bg-white border border-gray-200 rounded-xl p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-base font-semibold text-gray-900">Office Settings</h2>
          <p className="text-xs text-gray-500 mt-0.5">Configure attendance rules and office hours</p>
        </div>
        <button
          onClick={save}
          disabled={saving}
          className="px-4 py-2 bg-gray-900 hover:bg-gray-800 disabled:bg-gray-200 text-white text-sm font-semibold rounded-lg transition-colors"
        >
          {saving ? 'Saving...' : 'Save Changes'}
        </button>
      </div>

      {message && (
        <div className={`mb-4 px-3 py-2 rounded-lg text-xs font-medium ${
          message.type === 'success' ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'
        }`}>
          {message.text}
        </div>
      )}

      <div className="space-y-6">
        {/* Working hours */}
        <Section title="Office Hours">
          <div className="grid grid-cols-2 gap-4">
            <Field label="Start Time">
              <input
                type="time"
                value={form.officeStartTime || '11:00'}
                onChange={(e) => setForm((f) => ({ ...f, officeStartTime: e.target.value }))}
                className={INPUT}
              />
            </Field>
            <Field label="End Time">
              <input
                type="time"
                value={form.officeEndTime || '20:00'}
                onChange={(e) => setForm((f) => ({ ...f, officeEndTime: e.target.value }))}
                className={INPUT}
              />
            </Field>
            <Field label="Grace Period (minutes)">
              <input
                type="number"
                min={0}
                max={60}
                value={form.gracePeriodMinutes ?? 15}
                onChange={(e) => setForm((f) => ({ ...f, gracePeriodMinutes: Number(e.target.value) }))}
                className={INPUT}
              />
            </Field>
            <Field label="Daily Working Hours">
              <input
                type="number"
                min={1}
                max={24}
                value={form.dailyWorkingHours ?? 8}
                onChange={(e) => setForm((f) => ({ ...f, dailyWorkingHours: Number(e.target.value) }))}
                className={INPUT}
              />
            </Field>
          </div>
        </Section>

        {/* Working days */}
        <Section title="Working Days">
          <div className="flex flex-wrap gap-2">
            {DAYS.map((d, i) => (
              <button
                key={d}
                type="button"
                onClick={() => toggleDay(i)}
                className={`px-3 py-1.5 rounded-lg text-sm font-medium border transition-colors ${
                  (form.workingDays || []).includes(i)
                    ? 'bg-gray-900 text-white border-gray-900'
                    : 'bg-white text-gray-600 border-gray-300 hover:bg-gray-50'
                }`}
              >
                {d}
              </button>
            ))}
          </div>
        </Section>

        {/* Salary settings */}
        <Section title="Salary Calculation">
          <div className="grid grid-cols-2 gap-4">
            <Field label="Monthly Working Days (denominator)">
              <input
                type="number"
                min={1}
                value={form.monthlyWorkingDays ?? 22}
                onChange={(e) => setForm((f) => ({ ...f, monthlyWorkingDays: Number(e.target.value) }))}
                className={INPUT}
              />
            </Field>
            <Field label="Monthly Paid Leave Allowance (days)">
              <input
                type="number"
                min={0}
                value={form.monthlyPaidLeaveAllowance ?? 1}
                onChange={(e) => setForm((f) => ({ ...f, monthlyPaidLeaveAllowance: Number(e.target.value) }))}
                className={INPUT}
              />
            </Field>
          </div>
        </Section>

        {/* Late allowance */}
        <Section title="Late Arrival Rules">
          <div className="grid grid-cols-2 gap-4">
            <Field label="Free Late Arrivals Per Month">
              <input
                type="number"
                min={0}
                value={form.lateAllowancePerMonth ?? 2}
                onChange={(e) => setForm((f) => ({ ...f, lateAllowancePerMonth: Number(e.target.value) }))}
                className={INPUT}
              />
            </Field>
            <Field label="Leave Advance Notice (days)">
              <input
                type="number"
                min={0}
                value={form.leaveAdvanceNoticeDays ?? 7}
                onChange={(e) => setForm((f) => ({ ...f, leaveAdvanceNoticeDays: Number(e.target.value) }))}
                className={INPUT}
              />
            </Field>
          </div>

          <div className="mt-3">
            <label className="block text-xs font-medium text-gray-700 mb-1">Late Allowance Scope</label>
            <select
              value={form.lateAllowanceScope || 'all_lates'}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  lateAllowanceScope: e.target.value as 'all_lates' | 'early_lates_only',
                }))
              }
              className={INPUT}
            >
              <option value="all_lates">All late arrivals use the monthly allowance</option>
              <option value="early_lates_only">
                Only arrivals 11:16–11:30 use the allowance (later arrivals always deducted)
              </option>
            </select>
          </div>

          <label className="mt-3 flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={form.allowFullDayLeaveAbsorption ?? false}
              onChange={(e) =>
                setForm((f) => ({ ...f, allowFullDayLeaveAbsorption: e.target.checked }))
              }
              className="rounded"
            />
            <span className="text-sm text-gray-700">
              Allow monthly leave allowance to absorb <strong>full-day</strong> absence penalties
              (in addition to half-day)
            </span>
          </label>
        </Section>

        {/* Approved IPs */}
        <Section title="Approved Office IP Addresses">
          <p className="text-xs text-gray-500 mb-3">
            Employees can only mark attendance from these public IP addresses. The check is
            performed server-side.
          </p>
          <div className="space-y-2 mb-3">
            {(form.approvedIPs || []).map((ip) => (
              <div
                key={ip}
                className="flex items-center justify-between bg-gray-50 border border-gray-200 rounded-lg px-3 py-2"
              >
                <span className="text-sm font-mono text-gray-900">{ip}</span>
                <button
                  onClick={() => removeIp(ip)}
                  className="text-xs text-red-500 hover:text-red-700 font-medium"
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              placeholder="Add IP address (e.g. 203.0.113.42)"
              value={newIp}
              onChange={(e) => setNewIp(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && addIp()}
              className="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 text-[#1e2939]"
            />
            <button
              onClick={addIp}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-lg transition-colors"
            >
              Add
            </button>
            {device?.detectedIp && !(form.approvedIPs || []).includes(device.detectedIp) && (
              <button
                onClick={addCurrentIp}
                title={`Add ${device.detectedIp}, then Save Changes`}
                className="px-4 py-2 border border-gray-300 text-sm font-medium rounded-lg hover:bg-gray-50"
              >
                Use my current IP
              </button>
            )}
          </div>
        </Section>

        {/* Office computer: keeps a changing (non-static) office IP approved automatically */}
        {device && (
          <Section title="Office Computer">
            <p className="text-xs text-gray-500 mb-3">
              If your office internet has no static IP, mark one computer that stays in the office.
              While the CRM is open on it, it updates the office IP automatically every few minutes,
              during office hours on working days.
            </p>
            {device.registered ? (
              <div className="flex items-center justify-between bg-gray-50 border border-gray-200 rounded-lg px-3 py-2">
                <div className="min-w-0">
                  <span className="text-sm font-mono text-gray-900">{device.officeDeviceIp ?? '—'}</span>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {device.isThisDevice ? 'This computer' : 'Another computer'}
                    {device.officeDeviceLastSeenAt && ` · updated ${fmtDateTime(device.officeDeviceLastSeenAt)}`}
                  </p>
                </div>
                <button
                  onClick={() => changeOfficeDevice('DELETE')}
                  disabled={deviceBusy}
                  className="text-xs text-red-500 hover:text-red-700 font-medium disabled:opacity-50"
                >
                  Remove
                </button>
              </div>
            ) : (
              <p className="text-xs text-gray-500">No office computer is set.</p>
            )}
            {!device.isThisDevice && (
              <div className="mt-3">
                <button
                  onClick={() => changeOfficeDevice('POST')}
                  disabled={deviceBusy}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-200 text-white text-sm font-semibold rounded-lg transition-colors"
                >
                  {deviceBusy ? 'Saving...' : 'Use this computer as the office computer'}
                </button>
                <p className="text-xs text-gray-500 mt-1">
                  Do this while connected to the office internet. Current IP: {device.detectedIp ?? 'unknown'}
                </p>
              </div>
            )}
          </Section>
        )}
      </div>
    </div>
  );
}

const INPUT = 'w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 text-[#1e2939]';

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h3 className="text-sm font-semibold text-gray-800 mb-3">{title}</h3>
      {children}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-xs font-medium text-gray-700 mb-1">{label}</label>
      {children}
    </div>
  );
}
