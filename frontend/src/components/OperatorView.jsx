import React, { useState } from 'react';
import DualMachineLookup from './DualMachineLookup';
import SymptomPicker from './SymptomPicker';
import SoftwareLotoBanner from './SoftwareLotoBanner';
import MachineStatusBadge from './MachineStatusBadge';
import ConfirmationModal from './ConfirmationModal';
import StatusStrip from './StatusStrip';
import { useAuth } from '../context/AuthContext';
import { fetchApi } from '../api/client';
import { CheckCircle2, Cpu, ArrowRight, RefreshCw, FileText } from 'lucide-react';

export default function OperatorView() {
  const { machines, breakdowns, refreshData } = useAuth();
  const [selectedMachine, setSelectedMachine] = useState(null);
  const [symptom, setSymptom] = useState('STOPPED');
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [successResult, setSuccessResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  const activeBreakdown = selectedMachine
    ? breakdowns.find(b => b.machineId === selectedMachine.machineId && b.status !== 'CLOSED')
    : null;

  const handleTriggerConfirmModal = (e) => {
    e.preventDefault();
    if (!selectedMachine) return;
    setShowConfirmModal(true);
  };

  const handleReportBreakdown = async () => {
    if (!selectedMachine) return;
    setIsSubmitting(true);
    setErrorMsg('');
    setShowConfirmModal(false);

    try {
      const res = await fetchApi('/breakdowns', {
        method: 'POST',
        body: JSON.stringify({
          machineId: selectedMachine.machineId,
          reportedSymptom: symptom,
          notes
        })
      });

      setSuccessResult(res);
      await refreshData();
    } catch (err) {
      setErrorMsg(err.message || 'Failed to report breakdown.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResetForm = () => {
    setSuccessResult(null);
    setSelectedMachine(null);
    setNotes('');
    setSymptom('STOPPED');
  };

  return (
    <div className="space-y-4">
      <StatusStrip />

      <header className="panel flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <span className="label">Operator station</span>
          <h1 className="mt-1 font-cond text-lg font-bold uppercase tracking-wide text-ink">
            Report a machine breakdown
          </h1>
          <p className="mt-1 max-w-xl text-xs text-muted">
            Select a machine, choose the fault category you observed, and submit. Submitting engages the
            maintenance lock immediately.
          </p>
        </div>

        <button type="button" onClick={refreshData} className="btn" aria-label="Refresh machine status">
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Refresh status
        </button>
      </header>

      {!successResult && (
        <>
          <DualMachineLookup machines={machines} onSelectMachine={setSelectedMachine} />

          {selectedMachine && (
            <form onSubmit={handleTriggerConfirmModal} className="panel space-y-4 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-3">
                <div className="flex items-center gap-3">
                  <div className="border border-line bg-inset p-2.5 text-accent">
                    <Cpu className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div>
                    <span className="data text-xs font-bold text-ink">{selectedMachine.machineId}</span>
                    <h2 className="font-cond text-base font-bold uppercase tracking-wide text-ink">
                      {selectedMachine.name}
                    </h2>
                    <p className="text-xs text-muted">
                      {selectedMachine.lineLocation} <span className="text-line">/</span> Criticality{' '}
                      <strong className="text-ink">{selectedMachine.criticality}</strong>
                    </p>
                  </div>
                </div>

                <MachineStatusBadge status={selectedMachine.status} />
              </div>

              <SoftwareLotoBanner
                isLocked={selectedMachine.status !== 'AVAILABLE'}
                lockId={selectedMachine.activeLockId}
                timestamp={selectedMachine.activeLockTimestamp}
                technicianName={selectedMachine.activeLockTechnicianId}
                reason={activeBreakdown?.notes || activeBreakdown?.symptomLabel}
              />

              <SymptomPicker selectedSymptom={symptom} onSelectSymptom={setSymptom} />

              <div>
                <label htmlFor="operator-notes" className="label mb-1 flex items-center gap-1.5">
                  <FileText className="h-4 w-4 text-accent" aria-hidden="true" />
                  Operator observations (optional)
                </label>
                <textarea
                  id="operator-notes"
                  rows="2"
                  placeholder="e.g. Heavy grinding from spindle gear, line halted at 14:20"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="field"
                />
              </div>

              {errorMsg && (
                <p className="border border-locked bg-locked/10 p-3 text-xs text-ink" role="alert">
                  {errorMsg}
                </p>
              )}

              <div className="flex flex-col-reverse gap-3 border-t border-line pt-3 sm:flex-row sm:items-center sm:justify-between">
                <button type="button" onClick={() => setSelectedMachine(null)} className="btn btn-ghost">
                  Cancel selection
                </button>

                <button
                  type="submit"
                  disabled={isSubmitting || selectedMachine.status !== 'AVAILABLE'}
                  className={`btn btn-lg w-full justify-center sm:w-auto ${
                    selectedMachine.status === 'AVAILABLE' ? 'btn-danger' : ''
                  }`}
                >
                  {isSubmitting ? 'Engaging lock...' : 'Report & lock out'}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </form>
          )}
        </>
      )}

      {selectedMachine && (
        <ConfirmationModal
          isOpen={showConfirmModal}
          title="Confirm breakdown & lockout"
          message={`Report a breakdown for '${selectedMachine.name} (${selectedMachine.machineId})'? This immediately engages the digital maintenance lock and flags the equipment as unavailable.`}
          machineId={selectedMachine.machineId}
          actionType="DANGER"
          confirmText="Engage lock"
          cancelText="Go back"
          onConfirm={handleReportBreakdown}
          onCancel={() => setShowConfirmModal(false)}
          isProcessing={isSubmitting}
        />
      )}

      {successResult && (
        <div className="panel space-y-4 p-4">
          <div className="flex items-center gap-4 border-b border-line pb-4">
            <div className="border border-running bg-running/15 p-3 text-running">
              <CheckCircle2 className="h-7 w-7" aria-hidden="true" />
            </div>
            <div>
              <span className="label text-running">Breakdown ticket generated</span>
              <h2 className="data font-cond text-xl font-bold tracking-wide text-ink">
                {successResult.breakdown?.breakdownId}
              </h2>
              <p className="text-xs text-muted">
                Maintenance lock engaged for{' '}
                <strong className="text-ink">{successResult.breakdown?.machineId}</strong>.
              </p>
            </div>
          </div>

          <SoftwareLotoBanner isLocked={true} lockId={successResult.digitalLock?.lockId} />

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <div className="border border-line bg-inset p-3">
              <span className="label">Calculated priority</span>
              <span className="data mt-1 block text-sm font-bold text-locked">
                {successResult.breakdown?.priorityTier} ({successResult.breakdown?.calculatedPriorityScore}/100)
              </span>
            </div>
            <div className="border border-line bg-inset p-3">
              <span className="label">Machine state</span>
              <span className="data mt-1 block text-sm font-bold text-repair">{successResult.machineStatus}</span>
            </div>
            <div className="border border-line bg-inset p-3">
              <span className="label">Lock code</span>
              <span className="data mt-1 block text-sm font-bold text-ink">{successResult.digitalLock?.lockId}</span>
            </div>
          </div>

          <button type="button" onClick={handleResetForm} className="btn w-full sm:w-auto">
            Report another breakdown
          </button>
        </div>
      )}
    </div>
  );
}
