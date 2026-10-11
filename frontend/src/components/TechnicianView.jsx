import React, { useState } from 'react';
import TechnicianJobCard from './TechnicianJobCard';
import { useAuth } from '../context/AuthContext';
import { CheckCircle2, RefreshCw } from 'lucide-react';

export default function TechnicianView() {
  const { currentUser, jobCards, machines, breakdowns, refreshData } = useAuth();

  // Filter jobs assigned to active technician (or show all if admin/supervisor testing)
  const assignedJobs = jobCards.filter(j =>
    currentUser.role === 'ADMIN' || currentUser.role === 'SUPERVISOR' || j.assignedTechnicianId === currentUser.userId
  );

  const [selectedJobId, setSelectedJobId] = useState(assignedJobs[0]?.jobId || null);

  const selectedJobCard = jobCards.find(j => j.jobId === selectedJobId) || assignedJobs[0];
  const selectedMachine = selectedJobCard ? machines.find(m => m.machineId === selectedJobCard.machineId) : null;
  const selectedBreakdown = selectedJobCard ? breakdowns.find(b => b.breakdownId === selectedJobCard.breakdownId) : null;

  return (
    <div className="space-y-4">
      <header className="panel flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <span className="label">Technician</span>
          <h1 className="mt-1 font-cond text-lg font-bold uppercase tracking-wide text-ink">
            Assigned job cards
          </h1>
          <p className="mt-1 max-w-xl text-xs text-muted">
            Review machine history, log findings and parts, then move the repair through its stages.
          </p>
        </div>

        <button type="button" onClick={refreshData} className="btn">
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Refresh work orders
        </button>
      </header>

      {assignedJobs.length === 0 ? (
        <div className="panel flex flex-col items-center gap-3 p-8 text-center">
          <div className="border border-line bg-inset p-3 text-muted">
            <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
          </div>
          <h3 className="font-cond text-base font-bold uppercase tracking-wide text-ink">
            No active work orders
          </h3>
          <p className="max-w-md text-xs text-muted">
            You have no active breakdown assignments. Switch to the Supervisor role to confirm
            technician recommendations and assign job cards.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Work orders selection */}
          <div className="flex items-stretch gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Assigned job cards">
            {assignedJobs.map(job => {
              const machine = machines.find(m => m.machineId === job.machineId);
              const isSelected = selectedJobCard?.jobId === job.jobId;

              return (
                <button
                  key={job.jobId}
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setSelectedJobId(job.jobId)}
                  className={`shrink-0 border p-3 text-left transition-colors ${
                    isSelected ? 'border-accent bg-panel' : 'border-line bg-surface hover:bg-panel'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span className="data text-xs font-bold text-ink">{machine?.machineId || job.machineId}</span>
                    <span className="chip h-6 text-[10px]">{job.jobStage}</span>
                  </div>
                  <span className="mt-1 block max-w-[180px] truncate text-[11px] text-muted">{machine?.name}</span>
                </button>
              );
            })}
          </div>

          {selectedJobCard && (
            <TechnicianJobCard
              jobCard={selectedJobCard}
              machine={selectedMachine}
              breakdown={selectedBreakdown}
            />
          )}
        </div>
      )}
    </div>
  );
}
