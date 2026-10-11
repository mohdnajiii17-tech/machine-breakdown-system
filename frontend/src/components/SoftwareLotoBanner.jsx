import React from 'react';
import { Lock, ShieldAlert } from 'lucide-react';

// Physical lockout-tag treatment. Hazard stripe appears ONLY here and on the
// lock tag, never anywhere else in the interface.
export default function SoftwareLotoBanner({
  isLocked = true,
  lockId,
  timestamp,
  lockedBy,
  reason,
  technicianName,
}) {
  if (!isLocked) return null;

  const when = timestamp ? new Date(timestamp) : null;

  return (
    <div className="panel overflow-hidden" role="alert">
      <div className="hazard h-2 w-full" aria-hidden="true" />

      <div className="flex flex-col gap-3 bg-inset p-3 sm:flex-row sm:items-start sm:gap-4">
        <div className="rule-accent flex min-w-0 flex-1 items-start gap-3 pl-3">
          <div className="mt-0.5 shrink-0 border border-locked bg-locked/15 p-1.5 text-locked">
            <Lock className="h-5 w-5" aria-hidden="true" />
          </div>

          <div className="min-w-0 flex-1">
            <p className="font-cond text-base font-bold uppercase leading-none tracking-wide text-locked sm:text-lg">
              Locked out - do not operate
            </p>
            <p className="mt-1 text-xs text-muted">
              Digital maintenance lock is active. Physical Lockout/Tagout (LOTO) energy
              isolation is separate and still required.
            </p>

            <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">
              <div>
                <dt className="label">Lock code</dt>
                <dd className="data text-sm font-semibold text-ink">{lockId || 'PENDING'}</dd>
              </div>
              <div>
                <dt className="label">Locked</dt>
                <dd className="data text-sm text-ink">
                  {when ? when.toLocaleString() : 'Not recorded'}
                </dd>
              </div>
              <div>
                <dt className="label">Locked by</dt>
                <dd className="text-sm text-ink">{lockedBy || 'Control room'}</dd>
              </div>
              <div>
                <dt className="label">Assigned tech</dt>
                <dd className="text-sm text-ink">{technicianName || 'Unassigned'}</dd>
              </div>
            </dl>

            {reason && (
              <p className="mt-3 border-t border-line pt-2 text-xs text-ink">
                <span className="label mr-2 inline">Reason</span>
                {reason}
              </p>
            )}
          </div>
        </div>

        <div className="hidden shrink-0 items-center gap-2 border border-line bg-surface px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-muted sm:flex">
          <ShieldAlert className="h-4 w-4 text-locked" aria-hidden="true" />
          Isolation applied
        </div>
      </div>
    </div>
  );
}
