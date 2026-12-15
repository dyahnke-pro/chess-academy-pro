// 2026-12-15: after a killed session, EVERY tap went home (9 phones, up to 69
// bounces; a paying user wrote "Cannot access app"). The real router and the
// real sessionWatch: a killed launch lands home ONCE, and the student can then
// go where they tap.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { BrowserRouter, Routes, Route, Link } from 'react-router-dom';

vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => true } }));
vi.mock('../db/schema', () => ({
  db: { meta: {
    get: async () => ({ value: JSON.stringify({ startedAt: 0, lastBeat: 1000, route: '/openings', clean: false, poolWorkers: 0, analysing: false }) }),
    put: async () => undefined,
  } },
}));
vi.mock('../services/analytics', () => ({ captureEvent: () => undefined }));
vi.mock('../services/foregroundActivity', () => ({ holdBackfills: () => undefined }));
const audit = vi.fn();
vi.mock('../services/appAuditor', () => ({ logAppAudit: (...a: unknown[]) => { audit(...a); return Promise.resolve(); } }));

import { KilledLaunchLanding } from './KilledLaunchLanding';
import { __resetSessionWatchForTests } from '../services/sessionWatch';

function Shell(): JSX.Element {
  return (
    <BrowserRouter>
      <KilledLaunchLanding>
        <Routes>
          <Route path="/" element={<div><p>home page</p><Link to="/openings">to openings</Link><Link to="/tactics">to tactics</Link></div>} />
          <Route path="/openings" element={<div><p>openings page</p><Link to="/tactics">to tactics</Link></div>} />
          <Route path="/tactics" element={<p>tactics page</p>} />
        </Routes>
      </KilledLaunchLanding>
    </BrowserRouter>
  );
}

describe('a killed launch lands home once, then the student goes where they tap', () => {
  beforeEach(() => { __resetSessionWatchForTests(); audit.mockClear(); window.history.replaceState(null, '', '/openings'); });

  it('sends the launch home, then lets every later tap through', async () => {
    render(<Shell />);
    await screen.findByText('home page');
    fireEvent.click(screen.getByText('to openings'));
    await screen.findByText('openings page');
    fireEvent.click(screen.getByText('to tactics'));
    await screen.findByText('tactics page');
    // Give any re-run of the landing time to bounce, as it did on the phones.
    await new Promise((r) => setTimeout(r, 50));
    await waitFor(() => expect(screen.getByText('tactics page')).toBeTruthy());
    expect(window.location.pathname).toBe('/tactics');
    expect(audit.mock.calls.filter((c) => (c[0] as { kind: string }).kind === 'launch-landed-home')).toHaveLength(1);
  });
});
