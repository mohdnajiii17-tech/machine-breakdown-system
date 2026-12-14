import React from 'react';
import SupervisorExceptionDashboard from './SupervisorExceptionDashboard';
import StatusStrip from './StatusStrip';
import ActivityFeed from './ActivityFeed';
import MachineStatusBadge from './MachineStatusBadge';
import { useAuth } from '../context/AuthContext';
import { RefreshCw } from 'lucide-react';

export default function SupervisorView() {
  const { machines, breakdowns, refreshData, currentUser } = useAuth();
  const dashboardMode = currentUser.role === 'ADMIN' ? 'ALL' : 'DISPATCH';

  return (
    <div className="space-y-4">
      <header className="panel flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <span className="label">Supervisor</span>
          <h1 className="mt-1 font-cond text-lg font-bold uppercase tracking-wide text-ink">
            Dispatch &amp; safety clearance
          </h1>
          <p className="mt-1 max-w-xl text-xs text-muted">
            Assign technicians and review flagged delays. Pre-restart safety inspections are
            completed by the EHS inspector.
          </p>
        </div>

        <button type="button" onClick={refreshData} className="btn">
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Refresh dispatch
        </button>
      </header>

      <StatusStrip />

      <SupervisorExceptionDashboard mode={dashboardMode} />

      {/* Dense machine table + live activity feed */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="panel xl:col-span-2">
          <div className="panel-h">
            <h2 className="panel-title">Shop floor - live machine status</h2>
            <span className="meta">{machines.length} machines</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-xs">
              <thead className="border-b border-line bg-inset text-muted">
                <tr>
                  <th className="px-3 py-2 font-cond uppercase tracking-wide">Machine</th>
                  <th className="px-3 py-2 font-cond uppercase tracking-wide">Location</th>
                  <th className="px-3 py-2 font-cond uppercase tracking-wide">Status</th>
                  <th className="px-3 py-2 font-cond uppercase tracking-wide">Active fault</th>
                  <th className="px-3 py-2 font-cond uppercase tracking-wide">Priority</th>
                  <th className="px-3 py-2 font-cond uppercase tracking-wide">Lock code</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {machines.map(machine => {
                  const activeBreakdown = breakdowns.find(
                    b => b.machineId === machine.machineId && b.status !== 'CLOSED'
                  );

                  return (
                    <tr key={machine.machineId} className="hover:bg-inset">
                      <td className="px-3 py-2">
                        <span className="data font-bold text-ink">{machine.machineId}</span>
                        <span className="block text-[11px] text-muted">{machine.name}</span>
                      </td>
                      <td className="px-3 py-2 text-muted">{machine.lineLocation}</td>
                      <td className="px-3 py-2">
                        <MachineStatusBadge status={machine.status} size="sm" />
                      </td>
                      <td className="px-3 py-2 text-muted">
                        {activeBreakdown ? activeBreakdown.symptomLabel : <span className="text-line">-</span>}
                      </td>
                      <td className="px-3 py-2">
                        {activeBreakdown ? (
                          <span className="data font-bold text-locked">
                            {activeBreakdown.priorityTier} ({activeBreakdown.calculatedPriorityScore})
                          </span>
                        ) : (
                          <span className="text-line">-</span>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        <span className="data text-muted">{machine.activeLockId || '-'}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="xl:col-span-1">
          <ActivityFeed limit={10} />
        </div>
      </div>
    </div>
  );
}
