import React from 'react';
import { AlertTriangle, X } from 'lucide-react';

export default function ConfirmationModal({
  isOpen,
  title,
  message,
  machineId,
  actionType = 'DANGER',
  confirmText = 'Confirm action',
  cancelText = 'Cancel',
  onConfirm,
  onCancel,
  isProcessing = false,
}) {
  if (!isOpen) return null;

  const isDanger = actionType === 'DANGER';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-title"
    >
      <div className="panel max-h-[92vh] w-full overflow-y-auto sm:max-w-md">
        <div className="panel-h">
          <div className="flex items-center gap-2">
            <span className={`border p-1.5 ${isDanger ? 'border-locked text-locked' : 'border-accent text-accent'}`}>
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="font-cond text-xs font-semibold uppercase tracking-wider text-muted">
              Confirmation
            </span>
          </div>
          <button onClick={onCancel} className="btn btn-ghost h-8 w-8 px-0" aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 p-4">
          <h3 id="confirm-title" className="font-cond text-base font-bold uppercase tracking-wide text-ink">
            {title}
          </h3>
          <p className="text-sm text-muted">{message}</p>

          {machineId && (
            <div className="flex items-center justify-between border border-line bg-inset px-3 py-2 text-xs">
              <span className="label">Target machine</span>
              <span className="data font-semibold text-ink">{machineId}</span>
            </div>
          )}
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-line p-3 sm:flex-row sm:justify-end">
          <button type="button" onClick={onCancel} disabled={isProcessing} className="btn w-full sm:w-auto">
            {cancelText}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isProcessing}
            className={`btn w-full sm:w-auto ${isDanger ? 'btn-danger' : 'btn-primary'}`}
          >
            {isProcessing ? 'Working...' : confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}
