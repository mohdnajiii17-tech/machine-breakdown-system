import React from 'react';
import MachineStatusBadge from './MachineStatusBadge';
import { useAuth } from '../context/AuthContext';
import { AlertTriangle } from 'lucide-react';

export default function MachineHealthSummary() {
  const { machines, breakdowns, jobCards } = useAuth();
  const cutoff = Date.now() - 90 * 24 * 60 * 60 * 1000;

  const perMachine = machines
    .map(machine => {
      const recentCount = breakdowns.filter(
        b => b.machineId === machine.machineId && new Date(b.createdAt || b.timestamp).getTime() >= cutoff
      ).length;
      return { machineId: machine.machineId, name: machine.name, count: recentCount };
    })
    .sort((a, b) => b.count - a.count);

  const maxCount = Math.max(1, ...perMachine.map(p => p.count));

  return (
    <div className="space-y-4">
      <header className="panel p-4">
        <span className="label">Reliability</span>
        <h1 className="mt-1 font-cond text-lg font-bold uppercase tracking-wide text-ink">Machine health</h1>
        <p className="mt-1 max-w-xl text-xs text-muted">
          Breakdown counts, repair times, and repeated-failure alerts for each machine.
        </p>
      </header>

      {/* One honest chart: breakdowns per machine over the last 90 days */}
      <div className="panel">
        <div className="panel-h">
          <h2 className="panel-title">Breakdowns by machine - last 90 days</h2>
          <span className="meta">{breakdowns.length} total events</span>
        </div>
        <div className="space-y-2 p-3">
          {perMachine.map(p => (
            <div key={p.machineId} className="flex items-center gap-3">
              <span className="data w-20 shrink-0 text-xs font-bold text-ink">{p.machineId}</span>
              <div className="h-4 flex-1 border border-line bg-inset" role="img" aria-label={`${p.machineId}: ${p.count} breakdowns in the last 90 days`}>
                <div className="h-full bg-muted" style={{ width: `${(p.count / maxCount) * 100}%` }} />
              </div>
              <span className="data w-8 shrink-0 text-right text-xs text-muted">{p.count}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Dense machine grid */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
        {machines.map(machine => {
          const machineBreakdowns = breakdowns.filter(b => b.machineId === machine.machineId);
          const recentBreakdowns = machineBreakdowns.filter(
            b => new Date(b.createdAt || b.timestamp).getTime() >= cutoff
          );
          const hasRepeatedFailure = recentBreakdowns.length >= 3;
          const completedJobs = jobCards.filter(j => j.machineId === machine.machineId && j.startTime && j.completionTime);
          const mttrMinutes = completedJobs.length
            ? Math.round(
                completedJobs.reduce((sum, j) => sum + (new Date(j.completionTime) - new Date(j.startTime)), 0) /
                  completedJobs.length /
                  60000
              )
            : null;

          const healthTone =
            machine.healthScore >= 80 ? 'text-running' : machine.healthScore >= 65 ? 'text-repair' : 'text-locked';

          return (
            <div key={machine.machineId} className="panel flex flex-col justify-between p-4">
              <div>
                <div className="flex items-start justify-between gap-2 border-b border-line pb-3">
                  <div>
                    <span className="data text-xs font-bold text-ink">{machine.machineId}</span>
                    <h3 className="font-cond text-base font-bold uppercase tracking-wide text-ink">{machine.name}</h3>
                    <p className="text-xs text-muted">{machine.lineLocation}</p>
                  </div>
                  <div className="text-right">
                    <span className="label">Health</span>
                    <span className={`data block font-cond text-lg font-bold ${healthTone}`}>
                      {machine.healthScore}/100
                    </span>
                  </div>
                </div>

                {hasRepeatedFailure && (
                  <p className="mt-3 flex items-center gap-2 border border-locked bg-locked/10 p-2 text-[11px] text-locked">
                    <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                    Repeated failure: {recentBreakdowns.length} incidents in 90 days.
                  </p>
                )}

                <div className="mt-3 grid grid-cols-2 gap-2">
                  <div className="border border-line bg-inset p-2.5">
                    <span className="label">Total breakdowns</span>
                    <span className="data mt-0.5 block text-xs font-bold text-ink">
                      {machine.totalBreakdownsCount || machineBreakdowns.length}
                    </span>
                  </div>
                  <div className="border border-line bg-inset p-2.5">
                    <span className="label">Criticality</span>
                    <span className="mt-0.5 block text-xs font-bold text-ink">{machine.criticality}</span>
                  </div>
                  <div className="border border-line bg-inset p-2.5">
                    <span className="label">Avg repair time</span>
                    <span className="data mt-0.5 block text-xs font-bold text-running">
                      {mttrMinutes !== null ? `${mttrMinutes} min` : 'No data'}
                    </span>
                  </div>
                  <div className="border border-line bg-inset p-2.5">
                    <span className="label">Status</span>
                    <span className="mt-0.5 block">
                      <MachineStatusBadge status={machine.status} size="sm" />
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between border-t border-line pt-3 text-[11px] text-muted">
                <span>Last maintenance</span>
                <span className="data">{new Date(machine.lastMaintenanceDate).toLocaleDateString()}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
