import React, { useState, useEffect } from 'react';
import SoftwareLotoBanner from './SoftwareLotoBanner';
import MachineStatusBadge from './MachineStatusBadge';
import ConfirmationModal from './ConfirmationModal';
import { useAuth } from '../context/AuthContext';
import { fetchApi } from '../api/client';
import { Wrench, History, PackageCheck, CheckSquare, CheckCircle2 } from 'lucide-react';

export default function TechnicianJobCard({ jobCard, machine, breakdown }) {
  const { spareParts, refreshData } = useAuth();
  const [activeStage, setActiveStage] = useState(jobCard?.jobStage || 'START');
  const [findingsText, setFindingsText] = useState(jobCard?.findingsText || '');
  const [actionTakenText, setActionTakenText] = useState(jobCard?.actionTakenText || '');
  const [checklist, setChecklist] = useState(jobCard?.checklist || []);
  const [selectedPartId, setSelectedPartId] = useState('');
  const [partQuantity, setPartQuantity] = useState(1);
  const [isUpdating, setIsUpdating] = useState(false);
  const [showCompleteConfirm, setShowCompleteConfirm] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  // Inline missing-part flag (replaces the old blocking browser prompt).
  const [showMissingPartInput, setShowMissingPartInput] = useState(false);
  const [missingPartReason, setMissingPartReason] = useState('');

  // Keep local form state in sync when the server resets the card
  // (for example, an inspector rejects the repair and the stage returns to ACTION).
  useEffect(() => {
    setActiveStage(jobCard?.jobStage || 'START');
    setFindingsText(jobCard?.findingsText || '');
    setActionTakenText(jobCard?.actionTakenText || '');
    setChecklist(jobCard?.checklist || []);
  }, [jobCard?.jobId, jobCard?.jobStage, jobCard?.updatedAt]);

  const handleToggleChecklist = (checkId) => {
    setChecklist(prev => prev.map(c => c.checkId === checkId ? { ...c, passed: !c.passed } : c));
  };

  const handleUpdateStage = async (newStage) => {
    if (newStage === 'COMPLETED') {
      setShowCompleteConfirm(true);
      return;
    }
    await executeStageUpdate(newStage);
  };

  const executeStageUpdate = async (newStage) => {
    setIsUpdating(true);
    setStatusMsg('');
    setShowCompleteConfirm(false);

    try {
      await fetchApi(`/job-cards/${jobCard.jobId}/stage`, {
        method: 'PUT',
        body: JSON.stringify({
          stage: newStage,
          findingsText,
          actionTakenText,
          checklistResults: checklist
        })
      });

      setActiveStage(newStage);
      setStatusMsg(`Job card moved to stage '${newStage}'.`);
      await refreshData();
    } catch (err) {
      setStatusMsg(`Error: ${err.message}`);
    } finally {
      setIsUpdating(false);
    }
  };

  const handleLogSparePart = async (e) => {
    e.preventDefault();
    if (!selectedPartId) return;
    setIsUpdating(true);
    setStatusMsg('');

    try {
      await fetchApi(`/job-cards/${jobCard.jobId}/spare-part`, {
        method: 'POST',
        body: JSON.stringify({
          partId: selectedPartId,
          quantity: Number(partQuantity)
        })
      });

      setStatusMsg('Spare part deducted and logged on job card.');
      setSelectedPartId('');
      setPartQuantity(1);
      await refreshData();
    } catch (err) {
      setStatusMsg(`Part error: ${err.message}`);
    } finally {
      setIsUpdating(false);
    }
  };

  const handleFlagMissingPart = async () => {
    const reason = missingPartReason.trim();
    if (!reason) return;
    setIsUpdating(true);
    setStatusMsg('');

    try {
      await fetchApi(`/job-cards/${jobCard.jobId}/flag-unavailable-part`, {
        method: 'POST',
        body: JSON.stringify({ notes: reason })
      });
      setStatusMsg('Missing part flagged. Supervisor alerted on the exception dashboard.');
      setShowMissingPartInput(false);
      setMissingPartReason('');
      await refreshData();
    } catch (err) {
      setStatusMsg(`Flag error: ${err.message}`);
    } finally {
      setIsUpdating(false);
    }
  };

  const STAGES = [
    { id: 'START', label: '1. Start job' },
    { id: 'FINDING', label: '2. Findings' },
    { id: 'ACTION', label: '3. Action' },
    { id: 'PARTS_USED', label: '4. Parts log' },
    { id: 'COMPLETED', label: '5. Submit completion' }
  ];

  return (
    <div className="panel space-y-4 p-4">
      {/* Job card header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="chip data font-bold">JOB #{jobCard.jobId}</span>
            <span className="meta">Breakdown {jobCard.breakdownId}</span>
          </div>
          <h2 className="mt-2 flex items-center gap-2 font-cond text-xl font-bold uppercase tracking-wide text-ink">
            <Wrench className="h-5 w-5 text-accent" aria-hidden="true" />
            {machine?.name || jobCard.machineId}
          </h2>
          <p className="mt-0.5 text-xs text-muted">
            Location {machine?.lineLocation} <span className="text-line">/</span> Symptom{' '}
            <strong className="text-ink">{breakdown?.symptomLabel || breakdown?.reportedSymptom}</strong>
          </p>
        </div>

        <div className="flex flex-col items-start gap-1 sm:items-end">
          <MachineStatusBadge status={machine?.status || 'UNDER_MAINTENANCE'} />
          <span className="meta">
            Priority {breakdown?.priorityTier} ({breakdown?.calculatedPriorityScore}/100)
          </span>
        </div>
      </div>

      <SoftwareLotoBanner isLocked={true} lockId={machine?.activeLockId} />

      {/* Structured job stage progress */}
      <div>
        <span className="label mb-2">Structured repair progress</span>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5" role="group" aria-label="Repair progress stages">
          {STAGES.map((s, idx) => {
            const isActive = activeStage === s.id;
            const isPast = STAGES.findIndex(x => x.id === activeStage) > idx;

            return (
              <button
                key={s.id}
                type="button"
                onClick={() => handleUpdateStage(s.id)}
                disabled={isUpdating}
                className={`border px-3 py-2 text-center font-cond text-xs font-semibold uppercase tracking-wide transition-colors ${
                  isActive
                    ? 'border-accent bg-accent text-accent-ink'
                    : isPast
                    ? 'border-running bg-running/15 text-ink'
                    : 'border-line bg-panel text-muted hover:text-ink'
                }`}
              >
                {s.label}
              </button>
            );
          })}
        </div>
      </div>

      {statusMsg && (
        <p className="border border-line bg-inset p-3 text-xs text-ink" role="status">{statusMsg}</p>
      )}

      {/* Two-column work area */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Left: machine history + checklist */}
        <div className="space-y-4">
          <div className="border border-line bg-inset p-4">
            <h3 className="flex items-center gap-2 border-b border-line pb-2 font-cond text-xs font-semibold uppercase tracking-wide text-ink">
              <History className="h-4 w-4 text-accent" aria-hidden="true" />
              Auto-surfaced machine history
            </h3>

            {jobCard.surfacedHistory ? (
              <div className="mt-3 grid grid-cols-2 gap-2">
                <div className="border border-line bg-surface p-2.5">
                  <span className="label">Total past incidents</span>
                  <span className="data mt-0.5 block text-xs font-bold text-ink">
                    {jobCard.surfacedHistory.totalIncidentsCount} logged
                  </span>
                </div>
                <div className="border border-line bg-surface p-2.5">
                  <span className="label">Most common symptom</span>
                  <span className="mt-0.5 block text-xs font-bold text-ink">
                    {jobCard.surfacedHistory.mostFrequentSymptom}
                  </span>
                </div>
                <div className="col-span-2 border border-line bg-surface p-2.5">
                  <span className="label">Avg repair duration (MTTR)</span>
                  <span className="data mt-0.5 block text-xs font-bold text-running">
                    {jobCard.surfacedHistory.averageRepairTimeMinutes} minutes
                  </span>
                </div>
              </div>
            ) : (
              <p className="mt-3 text-xs text-muted">No prior incidents recorded for this equipment.</p>
            )}
          </div>

          <div className="border border-line bg-inset p-4">
            <h3 className="flex items-center gap-2 border-b border-line pb-2 font-cond text-xs font-semibold uppercase tracking-wide text-ink">
              <CheckSquare className="h-4 w-4 text-running" aria-hidden="true" />
              Inspection &amp; safety checklist
            </h3>

            <div className="mt-3 space-y-2">
              {checklist.map(item => (
                <label
                  key={item.checkId}
                  className={`flex cursor-pointer items-center gap-3 border p-2.5 text-xs transition-colors ${
                    item.passed ? 'border-running bg-running/10 text-ink' : 'border-line bg-surface text-muted hover:text-ink'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={item.passed}
                    onChange={() => handleToggleChecklist(item.checkId)}
                    className="h-4 w-4 shrink-0 accent-accent"
                  />
                  <span>{item.label}</span>
                </label>
              ))}
            </div>
          </div>
        </div>

        {/* Right: findings, actions, spare parts */}
        <div className="space-y-4">
          <div className="border border-line bg-inset p-4">
            <h3 className="flex items-center gap-2 border-b border-line pb-2 font-cond text-xs font-semibold uppercase tracking-wide text-ink">
              <Wrench className="h-4 w-4 text-accent" aria-hidden="true" />
              Diagnostic findings &amp; action log
            </h3>

            <div className="mt-3 space-y-3">
              <div>
                <label htmlFor="findings-text" className="label mb-1">Root cause finding</label>
                <input
                  id="findings-text"
                  type="text"
                  placeholder="e.g. Spindle bearing ball worn, thermal sensor failure"
                  value={findingsText}
                  onChange={(e) => setFindingsText(e.target.value)}
                  className="field"
                />
              </div>

              <div>
                <label htmlFor="action-taken-text" className="label mb-1">Action taken / repair executed</label>
                <textarea
                  id="action-taken-text"
                  rows="2"
                  placeholder="e.g. Replaced bearing 6205, lubricated housing, calibrated 0-axis"
                  value={actionTakenText}
                  onChange={(e) => setActionTakenText(e.target.value)}
                  className="field"
                />
              </div>
            </div>
          </div>

          <div className="border border-line bg-inset p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2">
              <h3 className="flex items-center gap-2 font-cond text-xs font-semibold uppercase tracking-wide text-ink">
                <PackageCheck className="h-4 w-4 text-accent" aria-hidden="true" />
                Spare parts stock &amp; usage
              </h3>

              {!showMissingPartInput && (
                <button
                  type="button"
                  onClick={() => setShowMissingPartInput(true)}
                  className="btn h-8 text-[11px]"
                >
                  Flag missing part
                </button>
              )}
            </div>

            {showMissingPartInput && (
              <div className="mt-3 border border-locked bg-locked/10 p-2.5">
                <span className="label mb-1 text-locked">Missing part delay - reason required</span>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    aria-label="Missing part reason"
                    placeholder="e.g. Bearing 6205 out of stock, ETA 2 days"
                    value={missingPartReason}
                    onChange={(e) => setMissingPartReason(e.target.value)}
                    className="field min-w-[160px] flex-1"
                  />
                  <button
                    type="button"
                    onClick={handleFlagMissingPart}
                    disabled={isUpdating || !missingPartReason.trim()}
                    className="btn btn-danger"
                  >
                    Flag delay
                  </button>
                  <button
                    type="button"
                    onClick={() => { setShowMissingPartInput(false); setMissingPartReason(''); }}
                    className="btn btn-ghost"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            <form onSubmit={handleLogSparePart} className="mt-3 flex flex-wrap gap-2">
              <select
                aria-label="Select spare part from stock"
                value={selectedPartId}
                onChange={(e) => setSelectedPartId(e.target.value)}
                className="field min-w-[140px] flex-1"
              >
                <option value="">Select spare part from stock...</option>
                {spareParts.map(p => (
                  <option key={p.partId} value={p.partId}>
                    {p.name} (Stock: {p.currentStock})
                  </option>
                ))}
              </select>

              <input
                type="number"
                min="1"
                max="10"
                aria-label="Spare part quantity"
                value={partQuantity}
                onChange={(e) => setPartQuantity(e.target.value)}
                className="field w-16 px-0 text-center"
              />

              <button type="submit" className="btn btn-primary">
                Deduct
              </button>
            </form>

            {jobCard.partsUsed && jobCard.partsUsed.length > 0 && (
              <div className="mt-3 border-t border-line pt-2">
                <span className="label mb-1">Parts used on this job</span>
                <div className="space-y-1">
                  {jobCard.partsUsed.map((pu, idx) => (
                    <div key={idx} className="flex justify-between border border-line bg-surface p-2 text-xs">
                      <span className="text-muted">{pu.partName}</span>
                      <strong className="data text-ink">{pu.quantity}x</strong>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Completion */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <p className="max-w-md text-xs text-muted">
          When complete, submit the job card for the supervisor 5-point safety inspection and machine release.
        </p>

        <button
          type="button"
          onClick={() => handleUpdateStage('COMPLETED')}
          disabled={isUpdating || activeStage === 'COMPLETED'}
          className={`btn w-full sm:w-auto ${
            activeStage === 'COMPLETED'
              ? 'border-running text-running'
              : 'border-running bg-running text-white'
          }`}
        >
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          {activeStage === 'COMPLETED' ? 'Submitted for inspection' : 'Complete repair & request release'}
        </button>
      </div>

      <ConfirmationModal
        isOpen={showCompleteConfirm}
        title="Confirm repair completion"
        message={`Mark repair work for '${machine?.name || jobCard.machineId}' as completed and submit it for supervisor safety inspection?`}
        machineId={jobCard.machineId}
        actionType="INFO"
        confirmText="Submit for inspection"
        cancelText="Keep editing"
        onConfirm={() => executeStageUpdate('COMPLETED')}
        onCancel={() => setShowCompleteConfirm(false)}
        isProcessing={isUpdating}
      />
    </div>
  );
}
