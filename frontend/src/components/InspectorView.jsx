import React from 'react';
import SupervisorExceptionDashboard from './SupervisorExceptionDashboard';
import StatusStrip from './StatusStrip';
import ActivityFeed from './ActivityFeed';
import { useAuth } from '../context/AuthContext';
import { RefreshCw, ShieldCheck } from 'lucide-react';

export default function InspectorView() {
  const { jobCards, refreshData } = useAuth();
  const pending = jobCards.filter(
    (job) => job.jobStage === 'COMPLETED' && !job.supervisorInspection?.passed
  ).length;

  return (
    <div className="space-y-4">
      <header className="panel flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <span className="label text-inspect">Inspector</span>
          <h1 className="mt-1 font-cond text-lg font-bold uppercase tracking-wide text-ink">
            Pre-restart safety clearance
          </h1>
          <p className="mt-1 max-w-xl text-xs text-muted">
            Review repairs completed by technicians and perform the 5-point safety inspection.
            Only an inspector or admin can pass or reject a repair, and the repairing technician
            can never approve their own work.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="chip h-8 border-inspect bg-inspect/15 text-inspect">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            {pending} awaiting inspection
          </span>
          <button type="button" onClick={refreshData} className="btn">
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Refresh inspections
          </button>
        </div>
      </header>

      <StatusStrip />

      <SupervisorExceptionDashboard mode="INSPECTION" />

      <ActivityFeed limit={10} />
    </div>
  );
}
