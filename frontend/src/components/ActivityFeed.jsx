import React from 'react';
import { useAuth } from '../context/AuthContext';

// Append-only activity feed styled like a shift log. Reads from audit logs.
export default function ActivityFeed({ limit = 8 }) {
  const { auditLogs } = useAuth();
  const logs = auditLogs.slice(0, limit);

  return (
    <div className="panel flex h-full flex-col">
      <div className="panel-h">
        <h2 className="panel-title">Live activity</h2>
        <span className="meta">{auditLogs.length} records</span>
      </div>

      {logs.length === 0 ? (
        <div className="flex flex-1 items-center justify-center p-6 text-center">
          <p className="text-xs text-muted">No activity recorded yet.</p>
        </div>
      ) : (
        <ul className="divide-y divide-line">
          {logs.map((log, i) => (
            <li key={log.logId || i} className="flex items-start gap-3 px-3 py-2">
              <span className="data shrink-0 pt-0.5 text-[10px] text-muted">
                {new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </span>
              <span className="min-w-0 flex-1 text-xs">
                <span className="font-semibold text-ink">{log.actorName}</span>
                <span className="text-muted"> / {log.actorRole}</span>
                <span className="block text-muted">
                  {log.actionType}
                  {log.machineId ? <span className="data ml-1 text-ink">{log.machineId}</span> : null}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
