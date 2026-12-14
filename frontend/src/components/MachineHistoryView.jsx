import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { fetchApi } from '../api/client';
import MachineStatusBadge from './MachineStatusBadge';
import { Clock, AlertTriangle, RefreshCw, Wrench } from 'lucide-react';

function formatDate(value) {
  if (!value) return '-';
  return new Date(value).toLocaleString();
}

function formatDuration(minutes) {
  if (!Number.isFinite(minutes)) return '-';
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m`;
}

export default function MachineHistoryView() {
  const { machines } = useAuth();
  const [selectedMachineId, setSelectedMachineId] = useState('');
  const [history, setHistory] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!selectedMachineId && machines.length > 0) {
      setSelectedMachineId(machines[0].machineId);
    }
  }, [machines, selectedMachineId]);

  const loadHistory = async (machineId) => {
    if (!machineId) return;
    setLoading(true);
    setError('');
    try {
      const data = await fetchApi(`/machines/${encodeURIComponent(machineId)}/history`);
      setHistory(data);
    } catch (err) {
      setError(err.message || 'Failed to load machine history.');
      setHistory(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHistory(selectedMachineId);
  }, [selectedMachineId]);

  const stats = history?.stats;
  const incidents = history?.breakdowns || [];
  const jobCards = history?.jobCards || [];
  const machine = history?.machine;

  return (
    <div className="space-y-4">
      <header className="panel flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <span className="label">Maintenance history</span>
          <h1 className="mt-1 font-cond text-lg font-bold uppercase tracking-wide text-ink">
            Machine breakdown &amp; downtime
          </h1>
          <p className="mt-1 max-w-xl text-xs text-muted">
            Every reported breakdown, the job card that repaired it, and the downtime recorded
            between report and release.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="history-machine" className="label">
            Machine
          </label>
          <select
            id="history-machine"
            value={selectedMachineId}
            onChange={(e) => setSelectedMachineId(e.target.value)}
            className="field w-52"
          >
            {machines.map((m) => (
              <option key={m.machineId} value={m.machineId}>
                {m.machineId} — {m.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => loadHistory(selectedMachineId)}
            className="btn"
            disabled={!selectedMachineId || loading}
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            {loading ? 'Loading...' : 'Refresh'}
          </button>
        </div>
      </header>

      {error && (
        <p className="border border-locked bg-locked/10 p-3 text-xs text-locked" role="alert">
          {error}
        </p>
      )}

      {machine && (
        <div className="panel flex flex-wrap items-center justify-between gap-3 p-4">
          <div>
            <span className="data text-sm font-bold text-ink">{machine.machineId}</span>
            <h2 className="font-cond text-base font-bold uppercase tracking-wide text-ink">
              {machine.name}
            </h2>
            <p className="meta mt-0.5">
              {machine.lineLocation} <span className="text-line">/</span> {machine.category}{' '}
              <span className="text-line">/</span> {machine.criticality} criticality
            </p>
          </div>
          <div className="flex items-center gap-3">
            <MachineStatusBadge status={machine.status} />
            <div className="text-right">
              <span className="label block">Health</span>
              <span className="data text-lg font-bold text-ink">{machine.healthScore}%</span>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <div className="panel p-3">
          <span className="label">Total breakdowns</span>
          <span className="data mt-1 block font-cond text-2xl font-bold text-ink">
            {stats?.totalBreakdowns ?? '-'}
          </span>
          <span className="meta mt-0.5 block">All recorded incidents</span>
        </div>
        <div className="panel p-3">
          <span className="label">Open incidents</span>
          <span className="data mt-1 block font-cond text-2xl font-bold text-repair">
            {stats?.openBreakdowns ?? '-'}
          </span>
          <span className="meta mt-0.5 block">Not yet released</span>
        </div>
        <div className="panel p-3">
          <span className="label">Total downtime</span>
          <span className="data mt-1 block font-cond text-2xl font-bold text-locked">
            {stats ? formatDuration(stats.totalDowntimeMinutes) : '-'}
          </span>
          <span className="meta mt-0.5 block">Closed incidents only</span>
        </div>
        <div className="panel p-3">
          <span className="label">Average downtime</span>
          <span className="data mt-1 block font-cond text-2xl font-bold text-ink">
            {stats ? formatDuration(stats.averageDowntimeMinutes) : '-'}
          </span>
          <span className="meta mt-0.5 block">Per closed incident</span>
        </div>
      </div>

      <div className="panel">
        <div className="panel-h">
          <h2 className="panel-title flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-locked" aria-hidden="true" />
            Breakdown incidents
          </h2>
          <span className="meta">{incidents.length} records</span>
        </div>

        {incidents.length === 0 ? (
          <p className="p-4 text-xs text-muted">No breakdowns recorded for this machine.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-xs">
              <thead className="border-b border-line bg-inset text-muted">
                <tr>
                  <th className="px-3 py-2 font-cond uppercase tracking-wide">Incident</th>
                  <th className="px-3 py-2 font-cond uppercase tracking-wide">Reported</th>
                  <th className="px-3 py-2 font-cond uppercase tracking-wide">Symptom</th>
                  <th className="px-3 py-2 font-cond uppercase tracking-wide">Priority</th>
                  <th className="px-3 py-2 font-cond uppercase tracking-wide">Status</th>
                  <th className="px-3 py-2 font-cond uppercase tracking-wide">Technician</th>
                  <th className="px-3 py-2 font-cond uppercase tracking-wide">Job stage</th>
                  <th className="px-3 py-2 font-cond uppercase tracking-wide">Downtime</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {incidents.map((incident) => (
                  <tr key={incident.breakdownId} className="hover:bg-inset">
                    <td className="px-3 py-2">
                      <span className="data font-bold text-ink">{incident.breakdownId}</span>
                      {incident.repeatedFailureFlag && (
                        <span className="ml-1 chip h-5 border-locked bg-locked/10 text-[10px] text-locked">
                          Repeat
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-muted">{formatDate(incident.createdAt)}</td>
                    <td className="px-3 py-2">{incident.symptomLabel}</td>
                    <td className="px-3 py-2">
                      <span
                        className={`data font-bold ${
                          incident.priorityTier === 'CRITICAL' ? 'text-locked' : 'text-repair'
                        }`}
                      >
                        {incident.priorityTier} ({incident.calculatedPriorityScore})
                      </span>
                    </td>
                    <td className="px-3 py-2">
                      <span className="chip h-6">{incident.status}</span>
                    </td>
                    <td className="px-3 py-2 text-muted">{incident.technicianId || '-'}</td>
                    <td className="px-3 py-2 text-muted">{incident.repairStage || '-'}</td>
                    <td className="px-3 py-2">
                      <span className="data text-ink">{formatDuration(incident.downtimeMinutes)}</span>
                      {incident.downtimeOpen && (
                        <span className="ml-1 text-[10px] text-repair">open</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="panel">
        <div className="panel-h">
          <h2 className="panel-title flex items-center gap-2">
            <Wrench className="h-4 w-4 text-accent" aria-hidden="true" />
            Job cards
          </h2>
          <span className="meta">{jobCards.length} records</span>
        </div>

        {jobCards.length === 0 ? (
          <p className="p-4 text-xs text-muted">No job cards recorded for this machine.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-xs">
              <thead className="border-b border-line bg-inset text-muted">
                <tr>
                  <th className="px-3 py-2 font-cond uppercase tracking-wide">Job</th>
                  <th className="px-3 py-2 font-cond uppercase tracking-wide">Breakdown</th>
                  <th className="px-3 py-2 font-cond uppercase tracking-wide">Stage</th>
                  <th className="px-3 py-2 font-cond uppercase tracking-wide">Technician</th>
                  <th className="px-3 py-2 font-cond uppercase tracking-wide">Parts</th>
                  <th className="px-3 py-2 font-cond uppercase tracking-wide">Completed</th>
                  <th className="px-3 py-2 font-cond uppercase tracking-wide">Inspection</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {jobCards.map((job) => (
                  <tr key={job.jobId} className="hover:bg-inset">
                    <td className="px-3 py-2 data font-bold text-ink">{job.jobId}</td>
                    <td className="px-3 py-2 text-muted">{job.breakdownId}</td>
                    <td className="px-3 py-2">
                      <span className="chip h-6">{job.jobStage}</span>
                    </td>
                    <td className="px-3 py-2 text-muted">{job.assignedTechnicianId}</td>
                    <td className="px-3 py-2 text-muted">{job.partsUsed?.length || 0}</td>
                    <td className="px-3 py-2 text-muted">{formatDate(job.completionTime)}</td>
                    <td className="px-3 py-2">
                      {job.supervisorInspection?.inspectionDate ? (
                        <span
                          className={`data font-bold ${
                            job.supervisorInspection.passed ? 'text-running' : 'text-locked'
                          }`}
                        >
                          {job.supervisorInspection.passed ? 'PASSED' : 'REJECTED'}
                        </span>
                      ) : (
                        <span className="text-line">Pending</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <p className="flex items-center gap-2 text-[11px] text-muted">
        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
        Downtime is measured from report time to job completion. Open incidents use the current time.
      </p>
    </div>
  );
}
