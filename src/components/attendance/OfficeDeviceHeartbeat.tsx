'use client';

import { useEffect } from 'react';

/** Set in localStorage on the browser an admin marked as the office computer. */
export const OFFICE_DEVICE_MARKER = 'office-device';
const INTERVAL_MS = 5 * 60 * 1000;

/**
 * Mounted on every page. Does nothing unless this browser is the office
 * computer; there it reports the current public IP every few minutes (and when
 * the connection comes back), so attendance keeps working when the office IP
 * changes. The server only accepts it with the office-device cookie, during
 * office hours.
 */
export default function OfficeDeviceHeartbeat() {
  useEffect(() => {
    if (typeof window === 'undefined' || localStorage.getItem(OFFICE_DEVICE_MARKER) !== '1') return;

    let stopped = false;
    const beat = async () => {
      if (stopped) return;
      try {
        const res = await fetch('/api/office-settings/office-device/heartbeat', { method: 'POST' });
        if (res.status === 403) {
          const data = await res.json().catch(() => null);
          if (data?.code === 'NOT_OFFICE_DEVICE') {
            // Another computer was marked, or this one was removed.
            localStorage.removeItem(OFFICE_DEVICE_MARKER);
            stopped = true;
          }
        }
      } catch {
        // Offline: the 'online' listener retries when the connection is back.
      }
    };
    const onVisible = () => { if (document.visibilityState === 'visible') beat(); };

    beat();
    const timer = window.setInterval(beat, INTERVAL_MS);
    window.addEventListener('online', beat);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      window.removeEventListener('online', beat);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  return null;
}
