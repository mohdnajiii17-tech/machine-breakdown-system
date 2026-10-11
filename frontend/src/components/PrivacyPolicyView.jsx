import React from 'react';
import { ShieldCheck } from 'lucide-react';

export default function PrivacyPolicyView() {
  return (
    <div className="space-y-4">
      <header className="panel p-4">
        <span className="label">Legal</span>
        <h1 className="mt-1 font-cond text-lg font-bold uppercase tracking-wide text-ink">Privacy policy</h1>
        <p className="meta mt-1">Last updated: October 10, 2026</p>
      </header>

      <div className="panel space-y-5 p-4 text-sm leading-relaxed text-muted">
        <section className="space-y-2">
          <h2 className="flex items-center gap-2 font-cond text-base font-bold uppercase tracking-wide text-ink">
            <ShieldCheck className="h-4 w-4 text-accent" aria-hidden="true" />
            1. Information we collect
          </h2>
          <p>
            This system stores the data you enter while reporting and resolving machine breakdowns.
            This includes your name, email address, and role, the machines you select, the symptoms
            and notes you submit, job card work logs, spare parts used, inspection results, and the
            related audit records.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-cond text-base font-bold uppercase tracking-wide text-ink">2. How we use information</h2>
          <p>
            The information is used only to operate the maintenance workflow: calculating repair
            priority, recommending technicians, tracking repair progress, recording safety
            inspections, and producing an audit trail for compliance purposes.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-cond text-base font-bold uppercase tracking-wide text-ink">3. Data storage</h2>
          <p>
            Records are stored in the application database configured for your deployment. When no
            database is available, the system runs on an in-memory store that is cleared when the
            process restarts.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-cond text-base font-bold uppercase tracking-wide text-ink">4. Data sharing</h2>
          <p>
            Data is available to users within your own deployment based on their role. We do not sell
            or share this data with third parties.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-cond text-base font-bold uppercase tracking-wide text-ink">5. Security</h2>
          <p>
            Access is restricted by user role. You are responsible for keeping your account
            credentials and access device secure.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-cond text-base font-bold uppercase tracking-wide text-ink">6. Your rights</h2>
          <p>
            You may request access to, correction of, or deletion of your personal data by contacting
            your system administrator.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-cond text-base font-bold uppercase tracking-wide text-ink">7. Contact</h2>
          <p>
            For questions about this policy, contact your system administrator or the plant safety
            office.
          </p>
        </section>
      </div>
    </div>
  );
}
