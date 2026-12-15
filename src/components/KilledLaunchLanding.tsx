import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { launchLanding } from '../services/sessionWatch';
import { logAppAudit } from '../services/appAuditor';

/**
 * 🔒 A KILLED LAUNCH LANDS ON HOME (2026-11-26). iOS reopens a killed web view
 * at the URL it died on; a page that killed it would open and kill it again.
 * Holds the routes for the one meta read that says whether the last session
 * was killed, then sends a killed launch to '/' before any page mounts.
 */
export function KilledLaunchLanding({ children }: { children: ReactNode }): JSX.Element | null {
  const navigate = useNavigate();
  // The router hands out a new `navigate` on every route change; the landing
  // is decided once per launch, so the effect reads it through a ref.
  const navigateRef = useRef(navigate);
  navigateRef.current = navigate;
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let alive = true;
    const opened = window.location.pathname;
    void launchLanding(opened)
      .then((landing) => {
        if (!alive) return;
        if (landing) {
          void logAppAudit({
            kind: 'launch-landed-home',
            category: 'app',
            source: 'App.KilledLaunchLanding',
            summary: `last session was killed — launch sent home from ${opened}`,
            details: JSON.stringify({ opened }),
          });
          void navigateRef.current(landing, { replace: true });
        }
      })
      .catch(() => undefined)
      .finally(() => { if (alive) setReady(true); });
    return () => { alive = false; };
  }, []);
  return ready ? <>{children}</> : null;
}
