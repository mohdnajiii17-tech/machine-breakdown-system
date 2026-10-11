import React from 'react';
import { useAuth } from '../context/AuthContext';

// Top strip of plain numbers for the dashboard. No charts, just counts.
export default function StatusStrip() {
  const { machines, breakdowns } = useAuth();

  const running = machines.filter(m => m.status === 'AVAILABLE').length;
  const locked = machines.filter(m => !['AVAILABLE', 'INSPECTION_APPROVED'].includes(m.status)).length;
  const awaiting = machines.filter(m => ['REPAIR_COMPLETED', 'INSPECTION_REQUIRED'].includes(m.status)).length;

  const durations = breakdowns
    .map(b => {
      const start = new Date(b.createdAt || b.timestamp).getTime();
      if (!Number.isFinite(start)) return null;
      const closedAt = b.closedAt || b.completedAt;
      const end = b.status === 'CLOSED' && closedAt ? new Date(closedAt).getTime() : Date.now();
      const hours = (end - start) / 3600000;
      return hours >= 0 ? hours : null;
    })
    .filter(v => v !== null);

  const avgDowntime = durations.length
    ? durations.reduce((sum, v) => sum + v, 0) / durations.length
    : null;

  const items = [
    { label: 'Running', value: running, tone: 'bg-running', sub: 'cleared, in production' },
    { label: 'Locked out', value: locked, tone: 'bg-locked', sub: 'isolation applied' },
    { label: 'Awaiting inspection', value: awaiting, tone: 'bg-inspect', sub: 'release pending' },
    {
      label: 'Avg downtime',
      value: avgDowntime === null ? '--' : `${avgDowntime.toFixed(1)}h`,
      tone: 'bg-accent',
      sub: durations.length ? `${durations.length} events` : 'no events',
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {items.map(item => (
        <div key={item.label} className="panel p-3">
          <div className="flex items-center gap-2">
            <span className={`swatch ${item.tone}`} aria-hidden="true" />
            <span className="label">{item.label}</span>
          </div>
          <p className="data mt-2 font-cond text-3xl font-bold leading-none text-ink">{item.value}</p>
          <p className="meta mt-1">{item.sub}</p>
        </div>
      ))}
    </div>
  );
}
