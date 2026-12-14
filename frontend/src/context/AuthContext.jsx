import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { fetchApi } from '../api/client';

const AuthContext = createContext();

export const DEFAULT_DEMO_USERS = [
  {
    userId: 'USR-OP-01',
    name: 'Alex Rivera',
    email: 'alex.operator@factory.com',
    role: 'OPERATOR',
    skills: [],
    badge: 'Operator (Line 1)',
  },
  {
    userId: 'USR-TECH-01',
    name: 'David Vance',
    email: 'david.vance@factory.com',
    role: 'TECHNICIAN',
    skills: ['MECHANICAL', 'HYDRAULIC'],
    badge: 'Senior Mechanical Tech',
  },
  {
    userId: 'USR-SUP-01',
    name: 'Marcus Brody',
    email: 'marcus.supervisor@factory.com',
    role: 'SUPERVISOR',
    skills: ['EHS', 'SAFETY'],
    badge: 'EHS & Line Supervisor',
  },
  {
    userId: 'USR-INS-01',
    name: 'Priya Nair',
    email: 'priya.inspector@factory.com',
    role: 'INSPECTOR',
    skills: ['EHS', 'INSPECTION', 'SAFETY'],
    badge: 'Pre-Restart Safety Inspector',
  },
  {
    userId: 'USR-ADMIN-01',
    name: 'System Admin',
    email: 'admin@factory.com',
    role: 'ADMIN',
    skills: ['ALL'],
    badge: 'Plant Operations Admin',
  },
];

export const DEMO_PASSWORD = 'Demo@1234';

export function AuthProvider({ children }) {
  const [currentUser, setCurrentUser] = useState(null);
  const [demoMode, setDemoMode] = useState(false);
  const [authReady, setAuthReady] = useState(false);

  const [machines, setMachines] = useState([]);
  const [breakdowns, setBreakdowns] = useState([]);
  const [jobCards, setJobCards] = useState([]);
  const [spareParts, setSpareParts] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [loading, setLoading] = useState(true);

  // Restore a saved session, but only after the API confirms the token is
  // still valid. An expired/invalid token is dropped and the login page shows.
  useEffect(() => {
    let cancelled = false;

    (async () => {
      let config = { demoMode: false };
      try {
        config = await fetchApi('/auth/config');
      } catch {
        // The backend may be starting; password login still works.
      }
      if (cancelled) return;

      const token = localStorage.getItem('auth_token');
      const savedAuthUser = localStorage.getItem('auth_user');

      let user = null;
      if (token) {
        if (savedAuthUser) {
          try {
            user = JSON.parse(savedAuthUser);
          } catch {
            user = null;
          }
        }

        try {
          // Authoritative user (and role) for this token.
          const me = await fetchApi('/auth/me');
          user = me;
          localStorage.setItem('auth_user', JSON.stringify(me));
        } catch (err) {
          if (err.status === 401 || err.status === 403) {
            localStorage.removeItem('auth_token');
            localStorage.removeItem('auth_user');
            user = null;
          }
          // Network errors keep the optimistic local session.
        }
      } else if (savedAuthUser) {
        // Stale profile with no token: never restore a session without one.
        localStorage.removeItem('auth_user');
      }

      if (cancelled) return;
      setDemoMode(Boolean(config.demoMode));
      setCurrentUser(user);
      setAuthReady(true);
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  // Switch Role function for the 1-click demo (never available outside demo mode).
  const switchRole = useCallback(
    (roleOrUser) => {
      if (!demoMode) return;
      const targetUser =
        typeof roleOrUser === 'string'
          ? DEFAULT_DEMO_USERS.find((u) => u.role === roleOrUser) || DEFAULT_DEMO_USERS[0]
          : roleOrUser;

      localStorage.removeItem('auth_token');
      localStorage.removeItem('auth_user');
      localStorage.setItem('demo_user', JSON.stringify(targetUser));
      setCurrentUser(targetUser);
    },
    [demoMode]
  );

  // Password login against the API. Works in demo and production modes.
  // `role` is the role selected on the login page and is verified server-side.
  const login = useCallback(async (identifier, password, role) => {
    const res = await fetchApi('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: identifier, password, role }),
    });

    localStorage.setItem('auth_token', res.token);
    localStorage.setItem('auth_user', JSON.stringify(res.user));
    localStorage.removeItem('demo_user');
    setCurrentUser(res.user);
    return res.user;
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem('auth_token');
    localStorage.removeItem('auth_user');
    localStorage.removeItem('demo_user');
    setCurrentUser(null);
  }, []);

  // Reload all core state from backend
  const refreshData = useCallback(async () => {
    if (!currentUser) return;
    try {
      setLoading(true);
      const [machinesData, ticketsData, jobsData, partsData, logsData] = await Promise.all([
        fetchApi('/machines').catch(() => []),
        fetchApi('/breakdowns').catch(() => []),
        fetchApi('/job-cards').catch(() => []),
        fetchApi('/spare-parts').catch(() => []),
        fetchApi('/audit').catch(() => []),
      ]);

      setMachines(machinesData);
      setBreakdowns(ticketsData);
      setJobCards(jobsData);
      setSpareParts(partsData);
      setAuditLogs(logsData);
    } catch (err) {
      console.error('Error refreshing state:', err);
    } finally {
      setLoading(false);
    }
  }, [currentUser]);

  useEffect(() => {
    if (currentUser) refreshData();
  }, [currentUser, refreshData]);

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        switchRole,
        login,
        logout,
        demoMode,
        authReady,
        machines,
        breakdowns,
        jobCards,
        spareParts,
        auditLogs,
        refreshData,
        loading,
        DEFAULT_DEMO_USERS,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
