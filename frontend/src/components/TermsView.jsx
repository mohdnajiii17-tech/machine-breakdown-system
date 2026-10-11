import React from 'react';
import { FileText } from 'lucide-react';

export default function TermsView() {
  return (
    <div className="space-y-4">
      <header className="panel p-4">
        <span className="label">Legal</span>
        <h1 className="mt-1 font-cond text-lg font-bold uppercase tracking-wide text-ink">Terms &amp; conditions</h1>
        <p className="meta mt-1">Last updated: October 10, 2026</p>
      </header>

      <div className="panel space-y-5 p-4 text-sm leading-relaxed text-muted">
        <section className="space-y-2">
          <h2 className="flex items-center gap-2 font-cond text-base font-bold uppercase tracking-wide text-ink">
            <FileText className="h-4 w-4 text-accent" aria-hidden="true" />
            1. Acceptance of terms
          </h2>
          <p>By using this system you agree to these terms. If you do not agree, do not use the system.</p>
        </section>

        <section className="space-y-2">
          <h2 className="font-cond text-base font-bold uppercase tracking-wide text-ink">2. Use of the system</h2>
          <p>
            This system supports breakdown reporting, technician dispatch, spare parts logging, and
            pre-restart safety inspection. Use it only for its intended maintenance and compliance
            purposes.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-cond text-base font-bold uppercase tracking-wide text-ink">3. Accounts and access</h2>
          <p>
            Access is granted by role. Do not share your credentials or act under another user's role.
            Actions taken under a role are recorded in the audit log.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-cond text-base font-bold uppercase tracking-wide text-ink">4. Safety notice</h2>
          <p>
            The digital maintenance lock in this system manages workflow state only. It does not
            replace physical Lockout/Tagout (LOTO) energy isolation. Physical LOTO procedures remain
            mandatory and are always required before work on equipment.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-cond text-base font-bold uppercase tracking-wide text-ink">5. Availability</h2>
          <p>
            The system is provided as is. Availability may be interrupted for maintenance or upgrades,
            and data held in the in-memory store is lost on restart.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-cond text-base font-bold uppercase tracking-wide text-ink">6. Limitation of liability</h2>
          <p>
            To the extent permitted by law, the operators of this system are not liable for losses
            arising from its use. Safety decisions must always follow your site's approved procedures.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-cond text-base font-bold uppercase tracking-wide text-ink">7. Changes to terms</h2>
          <p>
            These terms may be updated. Continued use of the system after an update means you accept
            the revised terms.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-cond text-base font-bold uppercase tracking-wide text-ink">8. Contact</h2>
          <p>
            For questions about these terms, contact your system administrator or the plant safety
            office.
          </p>
        </section>
      </div>
    </div>
  );
}
