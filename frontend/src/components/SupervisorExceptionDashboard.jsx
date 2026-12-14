import React, { useState } from 'react';
import SoftwareLotoBanner from './SoftwareLotoBanner';
import MachineStatusBadge from './MachineStatusBadge';
import ConfirmationModal from './ConfirmationModal';
import { useAuth } from '../context/AuthContext';
import { fetchApi } from '../api/client';
import {
  AlertOctagon, AlertTriangle, ShieldCheck, Wrench, XCircle, Key, FileCheck, Sparkles
} from 'lucide-react';

export default function SupervisorExceptionDashboard({ mode = 'ALL' }) {
  const { breakdowns, machines, jobCards, refreshData } = useAuth();
  const canAssign = mode !== 'INSPECTION';
  const canInspect = mode !== 'DISPATCH';
  const [selectedBreakdownForAssign, setSelectedBreakdownForAssign] = useState(null);
  const [recommendedTechs, setRecommendedTechs] = useState([]);
  const [selectedTechId, setSelectedTechId] = useState('');
  const [isAssigning, setIsAssigning] = useState(false);

  // Safety Inspection Modal state
  const [inspectionJobCard, setInspectionJobCard] = useState(null);
  const [supervisorNotes, setSupervisorNotes] = useState('');
  const [supervisorPin, setSupervisorPin] = useState('');
  const [inspectionChecklist, setInspectionChecklist] = useState([
    { id: 'I-01', item: 'Verify all physical safety guards & electrical covers are reinstalled', verified: true, note: '' },
    { id: 'I-02', item: 'Ensure all maintenance tools, meters & loose hardware are removed from area', verified: true, note: '' },
    { id: 'I-03', item: 'Confirm zero-energy de-energization state is verified clear', verified: true, note: '' },
    { id: 'I-04', item: 'Check work area clearance; ensure no personnel are within hazard zone', verified: true, note: '' },
    { id: 'I-05', item: 'Perform low-speed manual jog / preliminary rotation test run', verified: true, note: '' }
  ]);
  const [isInspecting, setIsInspecting] = useState(false);
  const [showReleaseConfirm, setShowReleaseConfirm] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  // Exception filters
  const unassignedBreakdowns = breakdowns.filter(b => b.status === 'LOCKED' || b.status === 'REPORTED');
  const pendingInspections = jobCards.filter(j => j.jobStage === 'COMPLETED' && (!j.supervisorInspection?.passed));
  const missingPartJobs = jobCards.filter(j => j.partUnavailableFlag);
  const repeatedFailureTickets = breakdowns.filter(b => b.repeatedFailureFlag);

  const allChecksVerified = inspectionChecklist.every(item => item.verified && item.note.trim().length > 0);
  const verifiedCount = inspectionChecklist.filter(item => item.verified).length;

  const handleOpenAssignModal = async (breakdown) => {
    setSelectedBreakdownForAssign(breakdown);
    setRecommendedTechs([]);
    setStatusMsg('');

    try {
      const res = await fetchApi(`/breakdowns/${breakdown.breakdownId}/recommended-technicians`);
      setRecommendedTechs(res.recommendations || []);
      if (res.recommendations && res.recommendations.length > 0) {
        setSelectedTechId(res.recommendations[0].technicianId);
      }
    } catch (err) {
      console.error('Error fetching recommendations:', err);
    }
  };

  const handleConfirmAssignment = async (e) => {
    e.preventDefault();
    if (!selectedBreakdownForAssign || !selectedTechId) return;
    setIsAssigning(true);
    setStatusMsg('');

    try {
      await fetchApi('/job-cards/assign', {
        method: 'POST',
        body: JSON.stringify({
          breakdownId: selectedBreakdownForAssign.breakdownId,
          technicianId: selectedTechId
        })
      });

      setStatusMsg('Technician assigned. Job card created.');
      setSelectedBreakdownForAssign(null);
      await refreshData();
    } catch (err) {
      setStatusMsg(`Assignment error: ${err.message}`);
    } finally {
      setIsAssigning(false);
    }
  };

  const handleToggleInspectionCheck = (id) => {
    setInspectionChecklist(prev => prev.map(item => item.id === id ? { ...item, verified: !item.verified } : item));
  };

  const handleInspectionNote = (id, value) => {
    setInspectionChecklist(prev => prev.map(item => item.id === id ? { ...item, note: value } : item));
  };

  const handleSubmitInspection = async (passed) => {
    if (!inspectionJobCard) return;
    if (passed) {
      setShowReleaseConfirm(true);
      return;
    }
    await executeInspection(false);
  };

  const executeInspection = async (passed) => {
    if (!inspectionJobCard) return;
    setIsInspecting(true);
    setStatusMsg('');
    setShowReleaseConfirm(false);

    try {
      const res = await fetchApi(`/job-cards/${inspectionJobCard.jobId}/supervisor-inspection`, {
        method: 'POST',
        body: JSON.stringify({
          passed,
          notes: supervisorNotes,
          checklistResults: inspectionChecklist,
          supervisorPin
        })
      });

      setStatusMsg(res.message);
      setInspectionJobCard(null);
      setSupervisorNotes('');
      setSupervisorPin('');
      await refreshData();
    } catch (err) {
      setStatusMsg(`Inspection error: ${err.message}`);
    } finally {
      setIsInspecting(false);
    }
  };

  const overview = [
    canAssign && { label: 'Unassigned tickets', value: unassignedBreakdowns.length, sub: 'Require dispatch', tone: 'text-repair', icon: AlertOctagon },
    canInspect && { label: 'Pending release', value: pendingInspections.length, sub: 'Require inspection', tone: 'text-inspect', icon: ShieldCheck },
    { label: 'Repeated failures', value: repeatedFailureTickets.length, sub: '3+ incidents / 90 days', tone: 'text-locked', icon: AlertTriangle },
    { label: 'Missing part delays', value: missingPartJobs.length, sub: 'Flagged by techs', tone: 'text-repair', icon: Wrench },
  ].filter(Boolean);

  const inspectionMachine = machines.find((m) => m.machineId === inspectionJobCard?.machineId);

  return (
    <div className="space-y-4">
      {/* Exception overview */}
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {overview.map(card => {
          const IconComponent = card.icon;
          return (
            <div key={card.label} className="panel flex items-center justify-between p-3">
              <div>
                <span className="label">{card.label}</span>
                <span className="data mt-1 block font-cond text-2xl font-bold text-ink">{card.value}</span>
                <span className="meta mt-0.5 block">{card.sub}</span>
              </div>
              <div className={`border border-line bg-inset p-2.5 ${card.tone}`}>
                <IconComponent className="h-5 w-5" aria-hidden="true" />
              </div>
            </div>
          );
        })}
      </div>

      {statusMsg && (
        <p className="border border-line bg-inset p-3 text-xs text-ink" role="status">{statusMsg}</p>
      )}

      {/* Pending pre-restart safety inspections */}
      {canInspect && pendingInspections.length > 0 && (
        <div className="panel">
          <div className="panel-h">
            <h2 className="panel-title">Pending pre-restart safety inspections</h2>
            <span className="chip border-inspect bg-inspect/15 text-inspect">
              {pendingInspections.length} action required
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 p-3 md:grid-cols-2">
            {pendingInspections.map(job => {
              const machine = machines.find(m => m.machineId === job.machineId);

              return (
                <div key={job.jobId} className="border border-line bg-inset p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="data text-xs font-bold text-ink">{job.machineId}</span>
                      <h3 className="font-cond text-sm font-bold uppercase tracking-wide text-ink">{machine?.name}</h3>
                      <p className="text-[11px] text-muted">Assigned tech {job.assignedTechnicianId}</p>
                    </div>
                    <MachineStatusBadge status="INSPECTION_REQUIRED" size="sm" />
                  </div>

                  <p className="mt-2 border border-line bg-surface p-2 text-xs text-muted">
                    <span className="label mr-2 inline">Tech finding</span>
                    {job.findingsText || 'Checklist passed.'}
                  </p>

                  <button
                    type="button"
                    onClick={() => setInspectionJobCard(job)}
                    className="btn btn-primary mt-3 w-full"
                  >
                    <FileCheck className="h-4 w-4" aria-hidden="true" />
                    Perform 5-point inspection
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Unassigned breakdown tickets */}
      {canAssign && (
      <div className="panel">
        <div className="panel-h">
          <h2 className="panel-title flex items-center gap-2">
            <AlertOctagon className="h-4 w-4 text-repair" aria-hidden="true" />
            Unassigned breakdown tickets
          </h2>
          <span className="meta">{unassignedBreakdowns.length} pending assignment</span>
        </div>

        {unassignedBreakdowns.length === 0 ? (
          <p className="p-4 text-xs text-muted">No unassigned breakdown tickets currently active.</p>
        ) : (
          <div className="grid grid-cols-1 gap-3 p-3 md:grid-cols-2 lg:grid-cols-3">
            {unassignedBreakdowns.map(ticket => {
              const machine = machines.find(m => m.machineId === ticket.machineId);

              return (
                <div key={ticket.breakdownId} className="flex flex-col justify-between border border-line bg-inset p-3">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="data text-xs font-bold text-ink">{ticket.breakdownId}</span>
                      <span className={`chip h-6 ${ticket.priorityTier === 'CRITICAL' ? 'border-locked bg-locked/15 text-locked' : 'border-repair bg-repair/15 text-repair'}`}>
                        {ticket.priorityTier} ({ticket.calculatedPriorityScore})
                      </span>
                    </div>

                    <h3 className="mt-1 font-cond text-sm font-bold uppercase tracking-wide text-ink">
                      {machine?.name || ticket.machineId}
                    </h3>
                    <p className="mt-0.5 text-xs text-repair">{ticket.symptomLabel}</p>

                    {ticket.repeatedFailureFlag && (
                      <p className="mt-2 flex items-center gap-1.5 border border-locked bg-locked/10 p-1.5 text-[11px] text-locked">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        Repeated failure ({ticket.repeatedFailureDetails?.incidentCount} in 90 days)
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleOpenAssignModal(ticket)}
                    className="btn mt-3 w-full"
                  >
                    <Sparkles className="h-4 w-4 text-accent" aria-hidden="true" />
                    Review recommendation &amp; assign
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
      )}

      {/* Technician assignment modal */}
      {selectedBreakdownForAssign && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true">
          <div className="panel flex max-h-[92vh] w-full flex-col sm:max-w-lg">
            <div className="panel-h">
              <div>
                <span className="label">Dispatch assignment</span>
                <h3 className="mt-0.5 font-cond text-sm font-bold uppercase tracking-wide text-ink">
                  Assign technician to {selectedBreakdownForAssign.machineId}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedBreakdownForAssign(null)}
                className="btn btn-ghost h-8 w-8 px-0"
                aria-label="Close"
              >
                <XCircle className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3">
              <span className="label mb-2 flex items-center gap-1.5">
                <Sparkles className="h-4 w-4 text-accent" aria-hidden="true" />
                Rule-based recommendations
              </span>

              <div className="space-y-2">
                {recommendedTechs.map((tech, idx) => {
                  const isSelected = selectedTechId === tech.technicianId;
                  return (
                    <button
                      type="button"
                      key={tech.technicianId}
                      onClick={() => setSelectedTechId(tech.technicianId)}
                      className={`w-full border p-3 text-left transition-colors ${
                        isSelected ? 'border-accent bg-panel' : 'border-line bg-inset hover:bg-surface'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <strong className="text-sm font-bold text-ink">{tech.name}</strong>
                          {idx === 0 && <span className="chip h-6 border-accent text-accent">Best match</span>}
                        </div>
                        <span className="data text-xs font-bold text-ink">{tech.matchScore} pts</span>
                      </div>

                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {tech.recommendationReasons?.map((r, rIdx) => (
                          <span key={rIdx} className="data border border-line bg-surface px-1.5 py-0.5 text-[10px] text-muted">
                            + {r}
                          </span>
                        ))}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <form onSubmit={handleConfirmAssignment} className="flex flex-col-reverse gap-2 border-t border-line p-3 sm:flex-row sm:justify-end">
              <button type="button" onClick={() => setSelectedBreakdownForAssign(null)} className="btn w-full sm:w-auto">
                Cancel
              </button>
              <button type="submit" disabled={isAssigning || !selectedTechId} className="btn btn-primary w-full sm:w-auto">
                {isAssigning ? 'Confirming...' : 'Confirm dispatch'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* 5-point pre-restart safety inspection modal */}
      {inspectionJobCard && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true">
          <div className="panel flex max-h-[92vh] w-full flex-col sm:max-w-xl">
            <div className="panel-h">
              <div>
                <span className="label text-inspect">Safety clearance &amp; unlock</span>
                <h3 className="mt-0.5 font-cond text-sm font-bold uppercase tracking-wide text-ink">
                  5-point inspection - {inspectionJobCard.machineId}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setInspectionJobCard(null)}
                className="btn btn-ghost h-8 w-8 px-0"
                aria-label="Close"
              >
                <XCircle className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-3">
              <SoftwareLotoBanner isLocked={true} lockId={inspectionMachine?.activeLockId || 'LOTO-KEY-ACTIVE'} />

              <div className="flex items-center justify-between">
                <span className="label">Pre-restart EHS verification</span>
                <span className="meta">{verifiedCount}/5 verified</span>
              </div>

              <div className="space-y-2">
                {inspectionChecklist.map(item => (
                  <div
                    key={item.id}
                    className={`border p-2.5 ${item.verified ? 'border-running bg-running/10' : 'border-line bg-inset'}`}
                  >
                    <label className="flex cursor-pointer items-start gap-3 text-xs text-ink">
                      <input
                        type="checkbox"
                        checked={item.verified}
                        onChange={() => handleToggleInspectionCheck(item.id)}
                        className="mt-0.5 h-4 w-4 shrink-0 accent-accent"
                      />
                      <span>{item.item}</span>
                    </label>
                    <input
                      type="text"
                      value={item.note}
                      onChange={(e) => handleInspectionNote(item.id, e.target.value)}
                      placeholder="Verification note (required)"
                      aria-label={`Note for ${item.id}`}
                      className="field mt-2 text-xs"
                    />
                  </div>
                ))}
              </div>

              <div className="space-y-3 pt-1">
                <div>
                  <label htmlFor="sup-inspection-notes" className="label mb-1">Inspector inspection notes</label>
                  <input
                    id="sup-inspection-notes"
                    type="text"
                    placeholder="Guards verified, tools cleared, zero-energy test passed..."
                    value={supervisorNotes}
                    onChange={(e) => setSupervisorNotes(e.target.value)}
                    className="field"
                  />
                </div>

                <div>
                  <label htmlFor="sup-pin" className="label mb-1 flex items-center gap-1.5">
                    <Key className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                    Inspector authorisation PIN
                  </label>
                  <input
                    id="sup-pin"
                    type="password"
                    placeholder="Enter inspection PIN"
                    value={supervisorPin}
                    onChange={(e) => setSupervisorPin(e.target.value)}
                    className="field data tracking-widest"
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-col-reverse gap-2 border-t border-line p-3 sm:flex-row sm:justify-between">
              <button
                type="button"
                onClick={() => handleSubmitInspection(false)}
                disabled={isInspecting}
                className="btn btn-danger w-full sm:w-auto"
              >
                Reject &amp; send for rework
              </button>

              <button
                type="button"
                onClick={() => handleSubmitInspection(true)}
                disabled={isInspecting || !allChecksVerified}
                className="btn border-running bg-running text-white w-full sm:w-auto"
              >
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                Approve &amp; release lock
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmationModal
        isOpen={showReleaseConfirm}
        title="Confirm clearance & lock release"
        message={`Approve pre-restart safety clearance for '${inspectionJobCard?.machineId}' and release the digital maintenance lock? The machine returns to operational (available) status.`}
        machineId={inspectionJobCard?.machineId}
        actionType="INFO"
        confirmText="Release lock"
        cancelText="Review again"
        onConfirm={() => executeInspection(true)}
        onCancel={() => setShowReleaseConfirm(false)}
        isProcessing={isInspecting}
      />
    </div>
  );
}
