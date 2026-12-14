import React, { useState, useEffect } from 'react';
import Navbar, { NAV_BY_ROLE } from './components/Navbar';
import OperatorView from './components/OperatorView';
import TechnicianView from './components/TechnicianView';
import SupervisorView from './components/SupervisorView';
import InspectorView from './components/InspectorView';
import MachineHealthSummary from './components/MachineHealthSummary';
import MachineHistoryView from './components/MachineHistoryView';
import AuditLogView from './components/AuditLogView';
import LoginView from './components/LoginView';
import NotFoundView from './components/NotFoundView';
import PrivacyPolicyView from './components/PrivacyPolicyView';
import TermsView from './components/TermsView';
import { useAuth, AuthProvider } from './context/AuthContext';

// Lightweight hash routing: the SPA is one page, but each role gets a
// dashboard URL (#/dashboard/operator, ...) so routes can be guarded.
const ROLE_SLUGS = {
  OPERATOR: 'operator',
  TECHNICIAN: 'technician',
  SUPERVISOR: 'supervisor',
  INSPECTOR: 'inspector',
  ADMIN: 'admin',
};

const SLUG_ROLES = Object.fromEntries(
  Object.entries(ROLE_SLUGS).map(([role, slug]) => [slug, role])
);

function readRoute() {
  const raw = window.location.hash.replace(/^#\/?/, '').toLowerCase();
  const [section, slug] = raw.split('/');
  if (section === 'dashboard') {
    return { name: 'dashboard', role: SLUG_ROLES[slug] || null };
  }
  return { name: 'login' };
}

function MainLayout() {
  const { currentUser, authReady, logout } = useAuth();
  const [activeTab, setActiveTab] = useState('WORKFLOW');
  const [route, setRoute] = useState(readRoute);

  // Keep the route in sync with browser back/forward and manual edits.
  useEffect(() => {
    const onHashChange = () => setRoute(readRoute());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Route guard: unauthenticated users land on the login page, and an
  // authenticated user can only stay on their own role's dashboard.
  useEffect(() => {
    if (!authReady) return;

    const replaceHash = (hash) => {
      if (window.location.hash !== hash) {
        window.history.replaceState(null, '', hash);
      }
      setRoute(readRoute());
    };

    if (!currentUser) {
      if (route.name !== 'login') replaceHash('#/login');
      return;
    }

    const ownHash = `#/dashboard/${ROLE_SLUGS[currentUser.role] || 'operator'}`;
    if (route.name !== 'dashboard' || route.role !== currentUser.role) {
      replaceHash(ownHash);
    }
  }, [authReady, currentUser, route]);

  // Never render a dashboard for a role the app does not know.
  useEffect(() => {
    if (currentUser && !NAV_BY_ROLE[currentUser.role]) logout();
  }, [currentUser, logout]);

  // Update the document title from the active section and role.
  useEffect(() => {
    if (!currentUser) {
      document.title = 'Sign in | Factory Lock';
      return;
    }
    let titlePrefix = 'Maintenance Control';
    if (activeTab === 'WORKFLOW') {
      titlePrefix = `${currentUser.role.charAt(0) + currentUser.role.slice(1).toLowerCase()} - Breakdown & Lock`;
    } else if (activeTab === 'HEALTH') {
      titlePrefix = 'Machine Health';
    } else if (activeTab === 'HISTORY') {
      titlePrefix = 'Machine History';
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
    if (!currentUser) return;
    const allowed = new Set([
      ...(NAV_BY_ROLE[currentUser.role] || []).map((t) => t.id),
      'PRIVACY',
      'TERMS',
      'NOT_FOUND',
    ]);
    if (!allowed.has(activeTab)) setActiveTab('WORKFLOW');
  }, [currentUser, activeTab]);

  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas text-ink">
        <div className="panel px-6 py-4">
          <span className="label">Factory Lock</span>
          <p className="mt-1 text-sm text-muted">Restoring your session...</p>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return <LoginView />;
  }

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
            {currentUser.role === 'SUPERVISOR' && <SupervisorView />}
            {currentUser.role === 'INSPECTOR' && <InspectorView />}
            {currentUser.role === 'ADMIN' && <SupervisorView />}
          </>
        )}

        {activeTab === 'HEALTH' && <MachineHealthSummary />}
        {activeTab === 'HISTORY' && <MachineHistoryView />}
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
