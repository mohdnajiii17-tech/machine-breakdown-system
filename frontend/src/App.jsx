import React, { useState, useEffect } from 'react';
import Navbar, { NAV_BY_ROLE } from './components/Navbar';
import OperatorView from './components/OperatorView';
import TechnicianView from './components/TechnicianView';
import SupervisorView from './components/SupervisorView';
import MachineHealthSummary from './components/MachineHealthSummary';
import AuditLogView from './components/AuditLogView';
import NotFoundView from './components/NotFoundView';
import PrivacyPolicyView from './components/PrivacyPolicyView';
import TermsView from './components/TermsView';
import { useAuth, AuthProvider } from './context/AuthContext';

function MainLayout() {
  const { currentUser } = useAuth();
  const [activeTab, setActiveTab] = useState('WORKFLOW');

  // Update the document title from the active section and role.
  useEffect(() => {
    let titlePrefix = 'Maintenance Control';
    if (activeTab === 'WORKFLOW') {
      titlePrefix = `${currentUser.role.charAt(0) + currentUser.role.slice(1).toLowerCase()} - Breakdown & Lock`;
    } else if (activeTab === 'HEALTH') {
      titlePrefix = 'Machine Health';
    } else if (activeTab === 'AUDIT') {
      titlePrefix = 'Audit Log';
    } else if (activeTab === 'PRIVACY') {
      titlePrefix = 'Privacy Policy';
    } else if (activeTab === 'TERMS') {
      titlePrefix = 'Terms & Conditions';
    } else if (activeTab === 'NOT_FOUND') {
      titlePrefix = '404 Not Found';
    }
    document.title = `${titlePrefix} | Factory Lock`;
  }, [activeTab, currentUser]);

  // Guard against a role not being allowed to view the current tab.
  useEffect(() => {
    const allowed = new Set([
      ...(NAV_BY_ROLE[currentUser.role] || []).map(t => t.id),
      'PRIVACY',
      'TERMS',
      'NOT_FOUND',
    ]);
    if (!allowed.has(activeTab)) setActiveTab('WORKFLOW');
  }, [currentUser.role, activeTab]);

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:border focus:border-accent focus:bg-accent focus:px-3 focus:py-2 focus:font-cond focus:text-xs focus:font-bold focus:uppercase focus:text-accent-ink"
      >
        Skip to content
      </a>

      <Navbar activeTab={activeTab} setActiveTab={setActiveTab} />

      <main
        id="main-content"
        className="mx-auto w-full max-w-[1600px] flex-1 space-y-4 px-3 py-4 sm:px-4 sm:py-6"
      >
        {activeTab === 'WORKFLOW' && (
          <>
            {currentUser.role === 'OPERATOR' && <OperatorView />}
            {currentUser.role === 'TECHNICIAN' && <TechnicianView />}
            {(currentUser.role === 'SUPERVISOR' || currentUser.role === 'ADMIN') && <SupervisorView />}
          </>
        )}

        {activeTab === 'HEALTH' && <MachineHealthSummary />}
        {activeTab === 'AUDIT' && <AuditLogView />}
        {activeTab === 'PRIVACY' && <PrivacyPolicyView />}
        {activeTab === 'TERMS' && <TermsView />}
        {activeTab === 'NOT_FOUND' && <NotFoundView onNavigateHome={setActiveTab} />}
      </main>

      <footer className="border-t border-line bg-surface">
        <div className="mx-auto flex max-w-[1600px] flex-col gap-2 px-3 py-3 text-[11px] text-muted sm:flex-row sm:items-center sm:justify-between">
          <span className="font-cond uppercase tracking-wide">Factory Lock - Maintenance Control System</span>

          <nav className="flex flex-wrap items-center gap-3" aria-label="Legal">
            <button
              type="button"
              onClick={() => setActiveTab('PRIVACY')}
              className="hover:text-ink hover:underline underline-offset-2"
            >
              Privacy policy
            </button>
            <span className="text-line" aria-hidden="true">/</span>
            <button
              type="button"
              onClick={() => setActiveTab('TERMS')}
              className="hover:text-ink hover:underline underline-offset-2"
            >
              Terms & conditions
            </button>
            <span className="text-line" aria-hidden="true">/</span>
            <span className="font-mono">Ref: OSHA 1910.147 LOTO</span>
          </nav>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <MainLayout />
    </AuthProvider>
  );
}
