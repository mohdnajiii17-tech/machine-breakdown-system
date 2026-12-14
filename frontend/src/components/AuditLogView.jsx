import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { Search, Filter, Download } from 'lucide-react';

const ACTION_OPTIONS = [
  'MACHINE_REGISTERED',
  'BREAKDOWN_REPORTED',
  'SOFTWARE_LOCK_ENGAGED',
  'TECHNICIAN_ASSIGNED',
  'JOB_STAGE_UPDATED',
  'SPARE_PART_USED',
  'PART_UNAVAILABLE_FLAGGED',
  'SAFETY_INSPECTION_PASSED',
  'SAFETY_INSPECTION_REJECTED',
  'SOFTWARE_LOCK_RELEASED',
];

export default function AuditLogView() {
  const { auditLogs } = useAuth();
  const [search, setSearch] = useState('');
  const [filterAction, setFilterAction] = useState('ALL');

  const filteredLogs = auditLogs.filter(log => {
    const matchesSearch = (log.machineId || '').toLowerCase().includes(search.toLowerCase()) ||
                          (log.actorName || '').toLowerCase().includes(search.toLowerCase()) ||
                          (log.details || '').toLowerCase().includes(search.toLowerCase());
    const matchesAction = filterAction === 'ALL' || log.actionType === filterAction;
    return matchesSearch && matchesAction;
  });

  const handleExport = () => {
    const headers = ['Timestamp', 'Actor', 'Role', 'Action', 'Machine', 'PreviousState', 'NewState', 'Details'];
    const rows = filteredLogs.map(log => [
      log.timestamp || '',
      log.actorName || '',
      log.actorRole || '',
      log.actionType || '',
      log.machineId || '',
      log.previousState || '',
      log.newState || '',
      log.details || '',
    ]);
    const escape = (value) => `"${String(value ?? '').replace(/"/g, '""')}"`;
    const csv = [headers, ...rows].map(row => row.map(escape).join(',')).join('\r\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `audit-log-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <header className="panel flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <span className="label">Compliance</span>
          <h1 className="mt-1 font-cond text-lg font-bold uppercase tracking-wide text-ink">Audit log</h1>
          <p className="mt-1 max-w-xl text-xs text-muted">
            Append-only record of lock events, state changes, work logs, and safety clearances.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="meta">{auditLogs.length} records</span>
          <button type="button" onClick={handleExport} className="btn">
            <Download className="h-4 w-4" aria-hidden="true" />
            Export CSV
          </button>
        </div>
      </header>

      {/* Filters */}
      <div className="panel flex flex-wrap items-center justify-between gap-3 p-3">
        <div className="relative min-w-[240px] flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted" aria-hidden="true" />
          <input
            type="text"
            placeholder="Search by machine ID, user, or action..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search audit trail"
            className="field pl-9"
          />
        </div>

        <div className="flex items-center gap-2">
          <Filter className="h-4 w-4 text-muted" aria-hidden="true" />
          <select
            value={filterAction}
            onChange={(e) => setFilterAction(e.target.value)}
            aria-label="Filter by event type"
            className="field w-auto"
          >
            <option value="ALL">All event types</option>
            {ACTION_OPTIONS.map(action => (
              <option key={action} value={action}>{action}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="panel overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-xs">
            <thead className="border-b border-line bg-inset text-muted">
              <tr>
                <th className="px-4 py-3 font-cond uppercase tracking-wide">Timestamp</th>
                <th className="px-4 py-3 font-cond uppercase tracking-wide">Actor</th>
                <th className="px-4 py-3 font-cond uppercase tracking-wide">Action</th>
                <th className="px-4 py-3 font-cond uppercase tracking-wide">Machine</th>
                <th className="px-4 py-3 font-cond uppercase tracking-wide">State transition</th>
                <th className="px-4 py-3 font-cond uppercase tracking-wide">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan="6" className="px-4 py-8 text-center text-muted">
                    No audit records match your filter.
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log, idx) => (
                  <tr key={log.logId || idx} className="hover:bg-inset">
                    <td className="data whitespace-nowrap px-4 py-3 text-muted">
                      {new Date(log.timestamp).toLocaleString()}
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-semibold text-ink">{log.actorName}</span>
                      <span className="block text-[11px] text-muted">{log.actorRole}</span>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`chip h-6 ${
                        log.actionType === 'SOFTWARE_LOCK_ENGAGED'
                          ? 'border-locked bg-locked/15 text-locked'
                          : log.actionType === 'SOFTWARE_LOCK_RELEASED'
                          ? 'border-running bg-running/15 text-running'
                          : 'text-muted'
                      }`}>
                        {log.actionType}
                      </span>
                    </td>
                    <td className="data px-4 py-3 font-bold text-ink">{log.machineId}</td>
                    <td className="px-4 py-3">
                      {log.previousState && log.newState ? (
                        <span className="data text-[11px]">
                          <span className="text-muted">{log.previousState}</span>
                          <span className="mx-1 text-line">-&gt;</span>
                          <span className="font-bold text-ink">{log.newState}</span>
                        </span>
                      ) : (
                        <span className="text-line">-</span>
                      )}
                    </td>
                    <td className="max-w-xs truncate px-4 py-3 text-muted">{log.details}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
