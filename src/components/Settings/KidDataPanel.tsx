/**
 * KidDataPanel — Settings → "Kids Mode progress" (PLAN-KIDS-PERSONA §D1).
 * The child's record stays on this device. A parent can let it go into the
 * backup and the cloud sync (off by default), and can delete it.
 */
import { useCallback, useEffect, useState } from 'react';
import { Baby, Trash2 } from 'lucide-react';
import { childDataConsented, deleteProfileRecord, setChildDataConsent } from '../../services/recordProfileData';
import { KID_PROFILE_ID } from '../../services/recordProfile';

export function KidDataPanel(): JSX.Element {
  const [consent, setConsent] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [removed, setRemoved] = useState<number | null>(null);
  useEffect(() => { let live = true; void childDataConsented().then((c) => { if (live) setConsent(c); }); return () => { live = false; }; }, []);

  const toggle = useCallback(async (): Promise<void> => {
    const next = !consent;
    setConsent(next);
    await setChildDataConsent(next).catch(() => setConsent(!next));
  }, [consent]);

  const remove = useCallback(async (): Promise<void> => {
    if (!confirming) { setConfirming(true); return; }
    setConfirming(false);
    setRemoved(await deleteProfileRecord(KID_PROFILE_ID).catch(() => 0));
  }, [confirming]);

  return (
    <div className="pt-4 border-t" style={{ borderColor: 'var(--color-border)' }}>
      <div className="rounded-xl p-4" style={{ background: 'var(--color-surface)' }} data-testid="kid-data-panel">
        <div className="flex items-center gap-2 mb-1">
          <Baby size={16} style={{ color: 'var(--color-accent)' }} />
          <span className="text-sm font-medium" style={{ color: 'var(--color-text)' }}>Kids Mode progress</span>
        </div>
        <p className="text-xs mb-3" style={{ color: 'var(--color-text-muted)' }}>
          Your child&apos;s progress stays on this device. It is never sent to analytics.
        </p>
        <label className="flex items-center justify-between text-sm mb-3" style={{ color: 'var(--color-text)' }}>
          <span>Include it in backups and cloud sync (parent consent)</span>
          <input type="checkbox" checked={consent} onChange={() => void toggle()} data-testid="kid-data-consent" />
        </label>
        <button
          type="button"
          onClick={() => void remove()}
          data-testid="kid-data-delete"
          className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium border"
          style={{ borderColor: 'var(--color-border)', color: 'var(--color-text)' }}
        >
          <Trash2 size={14} />
          {confirming ? 'Tap again to delete' : 'Delete my child\u2019s progress'}
        </button>
        {removed !== null && (
          <p className="text-xs mt-2" style={{ color: 'var(--color-text-muted)' }} data-testid="kid-data-deleted">Deleted.</p>
        )}
      </div>
    </div>
  );
}
