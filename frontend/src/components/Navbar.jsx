import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import NotificationBell from './NotificationBell';
import { Activity, Clock, AlertOctagon, Sun, Moon, Cpu, LogOut } from 'lucide-react';

// Role-based navigation. Each role only sees the sections it needs.
export const NAV_BY_ROLE = {
  OPERATOR: [
    { id: 'WORKFLOW', label: 'Report breakdown' },
    { id: 'HISTORY', label: 'History' },
  ],
  TECHNICIAN: [
    { id: 'WORKFLOW', label: 'Work orders' },
    { id: 'HEALTH', label: 'Machine health' },
    { id: 'HISTORY', label: 'History' },
  ],
  SUPERVISOR: [
    { id: 'WORKFLOW', label: 'Dispatch' },
    { id: 'HEALTH', label: 'Machine health' },
    { id: 'HISTORY', label: 'History' },
    { id: 'AUDIT', label: 'Audit log' },
  ],
  INSPECTOR: [
    { id: 'WORKFLOW', label: 'Inspections' },
    { id: 'HEALTH', label: 'Machine health' },
    { id: 'HISTORY', label: 'History' },
    { id: 'AUDIT', label: 'Audit log' },
  ],
  ADMIN: [
    { id: 'WORKFLOW', label: 'Dispatch' },
    { id: 'HEALTH', label: 'Machine health' },
    { id: 'HISTORY', label: 'History' },
    { id: 'AUDIT', label: 'Audit log' },
  ],
};

const ROLE_ABBR = {
  OPERATOR: 'OP',
  TECHNICIAN: 'TECH',
  SUPERVISOR: 'SUP',
  INSPECTOR: 'INS',
  ADMIN: 'ADMIN',
};

export default function Navbar({ activeTab, setActiveTab }) {
  const {
    currentUser,
    switchRole,
    DEFAULT_DEMO_USERS,
    breakdowns,
    demoMode,
    logout,
  } = useAuth();
  const [time, setTime] = useState(new Date());
  const [theme, setTheme] = useState(() => localStorage.getItem('theme') || 'dark');

  useEffect(() => {
    const timer = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('theme', theme);
  }, [theme]);

  const activeLocksCount = breakdowns.filter((b) => b.status !== 'CLOSED').length;
  const tabs = NAV_BY_ROLE[currentUser.role] || NAV_BY_ROLE.OPERATOR;

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-surface">
      {/* Telemetry strip: system id, clock, theme, notifications, auth controls */}
      <div className="border-b border-line bg-inset">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-2 px-3 py-1.5">
          <div className="flex items-center gap-3 text-[11px]">
            <span className="flex items-center gap-1.5 font-cond font-semibold uppercase tracking-wider text-ink">
              <Activity className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
              Maintenance Control
            </span>
            <span className="hidden text-line sm:inline" aria-hidden="true">/</span>
            <span className="hidden items-center gap-1 font-mono text-muted sm:flex">
              <Clock className="h-3 w-3" aria-hidden="true" />
              {time.toLocaleTimeString()}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              className="btn h-7 px-2"
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              title="Toggle theme"
            >
              {theme === 'dark' ? (
                <Sun className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Moon className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>

            <NotificationBell />

            {demoMode && (
              <div className="flex items-stretch border border-line bg-panel" role="group" aria-label="Demo role switcher">
                {DEFAULT_DEMO_USERS.map((user) => {
                  const isActive = currentUser.userId === user.userId;
                  return (
                    <button
                      key={user.userId}
                      onClick={() => switchRole(user)}
                      title={user.role}
                      aria-pressed={isActive}
                      className={`h-7 px-2 font-mono text-[10px] font-semibold uppercase tracking-wide transition-colors ${
                        isActive ? 'bg-accent text-accent-ink' : 'text-muted hover:bg-surface hover:text-ink'
                      }`}
                    >
                      {ROLE_ABBR[user.role] || user.role}
                    </button>
                  );
                })}
              </div>
            )}

            <button
              type="button"
              onClick={logout}
              className="btn h-7 px-2"
              title="Sign out"
              aria-label="Sign out"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Sign out</span>
            </button>

            <span className="chip h-7" title={`Signed in as ${currentUser.role}`}>
              <span className="swatch bg-accent" aria-hidden="true" />
              {ROLE_ABBR[currentUser.role] || currentUser.role}
            </span>
          </div>
        </div>
      </div>

      {/* Identity + primary navigation */}
      <div className="mx-auto flex max-w-[1600px] flex-col gap-2 px-3 py-2.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-3">
          <div className="border border-accent bg-accent p-1.5 text-accent-ink">
            <Cpu className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="font-cond text-sm font-bold uppercase leading-none tracking-wide text-ink">
              Factory Lock
            </p>
            <p className="meta mt-1 truncate">
              {currentUser.name} <span className="text-line">/</span>{' '}
              {currentUser.badge || currentUser.role}
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          {activeLocksCount > 0 && (
            <span className="chip h-8 self-start border-locked bg-locked/15 text-locked sm:self-auto">
              <AlertOctagon className="h-4 w-4" aria-hidden="true" />
              {activeLocksCount} locked out
            </span>
          )}

          <nav className="flex items-stretch overflow-x-auto border border-line bg-inset" aria-label="Primary">
            {tabs.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`h-9 shrink-0 border-b-2 px-3 font-cond text-xs font-semibold uppercase tracking-wide transition-colors ${
                    isActive
                      ? 'border-accent bg-panel text-ink'
                      : 'border-transparent text-muted hover:text-ink'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>
        </div>
      </div>
    </header>
  );
}
