import React from 'react';
import { AlertOctagon, Home } from 'lucide-react';

export default function NotFoundView({ onNavigateHome }) {
  return (
    <div className="flex min-h-[70vh] items-center justify-center p-4">
      <div className="panel w-full max-w-lg space-y-5 p-6 text-center">
        <div className="mx-auto flex w-16 items-center justify-center border border-locked bg-locked/15 p-3 text-locked">
          <AlertOctagon className="h-8 w-8" aria-hidden="true" />
        </div>

        <div>
          <span className="chip border-locked bg-locked/15 text-locked">Error 404 - not found</span>
          <h1 className="mt-3 font-cond text-2xl font-bold uppercase tracking-wide text-ink">
            Invalid route or equipment ID
          </h1>
          <p className="mx-auto mt-2 max-w-sm text-xs text-muted">
            The requested machine identifier, breakdown ticket, or system route does not exist in the
            active factory database.
          </p>
        </div>

        <div className="space-y-2 border border-line bg-inset p-4 text-left text-xs">
          <div className="flex justify-between">
            <span className="text-muted">HTTP status</span>
            <strong className="data text-locked">404 NOT_FOUND</strong>
          </div>
          <div className="flex justify-between">
            <span className="text-muted">Suggested action</span>
            <span className="text-ink">Return to the active dashboard</span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigateHome && onNavigateHome('WORKFLOW')}
          className="btn btn-primary btn-lg w-full justify-center"
        >
          <Home className="h-4 w-4" aria-hidden="true" />
          Return to dashboard
        </button>
      </div>
    </div>
  );
}
