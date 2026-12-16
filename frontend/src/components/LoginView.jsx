import React, { useState } from 'react';
import { useAuth, DEMO_PASSWORD } from '../context/AuthContext';
import {
  AlertOctagon,
  Cpu,
  GraduationCap,
  KeyRound,
  LogIn,
  Mail,
  ShieldCheck,
  Users,
} from 'lucide-react';

// Every role that has a dashboard in this app. INSPECTOR is kept because the
// pre-restart safety workflow already depends on it.
export const LOGIN_ROLES = [
  { value: 'OPERATOR', label: 'Operator', hint: 'Report breakdowns and view machine history' },
  { value: 'TECHNICIAN', label: 'Technician', hint: 'Work assigned job cards and repairs' },
  { value: 'SUPERVISOR', label: 'Supervisor', hint: 'Dispatch technicians and audit the floor' },
  { value: 'INSPECTOR', label: 'Inspector', hint: 'Pass or reject pre-restart inspections' },
  { value: 'ADMIN', label: 'Admin', hint: 'Full access across every station' },
];

const DEMO_ACCOUNTS = [
  { label: 'Operator', role: 'OPERATOR', email: 'alex.operator@factory.com' },
  { label: 'Technician', role: 'TECHNICIAN', email: 'david.vance@factory.com' },
  { label: 'Supervisor', role: 'SUPERVISOR', email: 'marcus.supervisor@factory.com' },
  { label: 'Inspector', role: 'INSPECTOR', email: 'priya.inspector@factory.com' },
  { label: 'Admin', role: 'ADMIN', email: 'admin@factory.com' },
];

const TEAM_MEMBERS = [
  { name: 'Mohammed Naji Ajaz ul haq', usn: '3GN24CS077' },
  { name: 'Mohammad Umair Ahmed', usn: '3GN24CS066' },
  { name: 'Mujtaba Saleem Shayer', usn: '3GN24CS087' },
  { name: 'Mani Meghani', usn: '3GN24CS057' },
];

function AboutRow({ icon, label, value }) {
  return (
    <div className="flex items-start gap-2 border border-line bg-inset px-2.5 py-2">
      <span className="mt-0.5 shrink-0 text-muted">{icon}</span>
      <div className="min-w-0">
        <p className="label">{label}</p>
        <p className="mt-0.5 text-xs text-ink">{value}</p>
      </div>
    </div>
  );
}

export default function LoginView() {
  const { login } = useAuth();
  const [role, setRole] = useState('OPERATOR');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const selectedRole = LOGIN_ROLES.find((r) => r.value === role);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!identifier.trim() || !password) {
      setError('Enter your email and password to sign in.');
      return;
    }
    setBusy(true);
    try {
      await login(identifier.trim(), password, role);
    } catch (err) {
      setError(err.message || 'Sign in failed.');
    } finally {
      setBusy(false);
    }
  };

  const useAccount = (account) => {
    setRole(account.role);
    setIdentifier(account.email);
    setPassword(DEMO_PASSWORD);
    setError('');
  };

  return (
    <div className="flex min-h-screen justify-center bg-canvas px-3 py-6 text-ink sm:px-4 sm:py-10">
      <div className="w-full max-w-2xl space-y-4">
        {/* Brand */}
        <div className="flex items-center gap-3">
          <div className="border border-ink bg-ink p-2 text-canvas">
            <Cpu className="h-6 w-6" aria-hidden="true" />
          </div>
          <div>
            <p className="font-cond text-lg font-bold uppercase leading-none tracking-wide text-ink">
              Factory Lock
            </p>
            <p className="meta mt-1">Maintenance control &amp; safety clearance</p>
          </div>
        </div>

        {/* About us */}
        <section className="panel" aria-labelledby="about-heading">
          <div className="panel-h">
            <h2 id="about-heading" className="panel-title">
              About us
            </h2>
            <span className="meta">Machine Breakdown &amp; Maintenance System</span>
          </div>

          <div className="space-y-4 p-4 sm:p-5">
            <div className="border-b border-line pb-4">
              <div className="flex items-start gap-3 sm:gap-4">
                <img
                  src="/assets/gndec-logo.png"
                  alt="Guru Nanak Dev Engineering College logo"
                  width="64"
                  height="64"
                  className="h-16 w-16 shrink-0 rounded-xl border border-line bg-inset object-contain"
                />
                <div className="min-w-0">
                  <p className="text-xl font-bold leading-snug text-ink">
                    Guru Nanak Dev Engineering College, Bidar
                  </p>
                  <p className="mt-1 text-[15px] leading-snug text-muted">
                    Department of Computer Science and Engineering
                  </p>
                </div>
              </div>
            </div>

            <div>
              <p className="label mb-2 flex items-center gap-1.5">
                <Users className="h-4 w-4 text-muted" aria-hidden="true" />
                Team members
              </p>
              <ul className="grid grid-cols-1 gap-1 sm:grid-cols-2">
                {TEAM_MEMBERS.map((member) => (
                  <li
                    key={member.usn}
                    className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1 border border-line bg-inset px-2.5 py-2"
                  >
                    <span className="text-xs font-semibold text-ink">{member.name}</span>
                    <span className="data text-[11px] text-muted">{member.usn}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="border-t border-line pt-3">
              <AboutRow
                icon={<GraduationCap className="h-4 w-4" aria-hidden="true" />}
                label="Guide"
                value="Prof. Manikrao Mulge"
              />
            </div>
          </div>
        </section>

        {/* Login */}
        <section className="panel" aria-labelledby="login-heading">
          <div className="panel-h">
            <h1
              id="login-heading"
              className="font-cond text-base font-bold uppercase tracking-wide text-ink"
            >
              Sign in to the floor
            </h1>
            <span className="chip h-6">
              <span className="swatch bg-ink" aria-hidden="true" />
              Secure access
            </span>
          </div>

          <div className="space-y-4 p-4 sm:p-5">
            <p className="text-xs text-muted">
              One access point for the whole floor. Pick your role, then sign in with your plant
              email and password.
            </p>

            <form onSubmit={handleSubmit} className="space-y-3" noValidate>
              <fieldset>
                <legend className="label mb-1">Sign in as</legend>
                <div className="grid grid-cols-2 gap-1 sm:grid-cols-5">
                  {LOGIN_ROLES.map((r, index) => (
                    <div
                      key={r.value}
                      className={index === LOGIN_ROLES.length - 1 ? 'col-span-2 sm:col-span-1' : ''}
                    >
                      <input
                        type="radio"
                        id={`login-role-${r.value}`}
                        name="login-role"
                        value={r.value}
                        checked={role === r.value}
                        onChange={() => setRole(r.value)}
                        className="peer sr-only"
                      />
                      <label
                        htmlFor={`login-role-${r.value}`}
                        className="flex h-10 cursor-pointer items-center justify-center border border-line bg-inset px-2 font-cond text-xs font-semibold uppercase tracking-wide text-muted transition-colors hover:text-ink peer-checked:border-ink peer-checked:bg-ink peer-checked:text-canvas peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ink"
                      >
                        {r.label}
                      </label>
                    </div>
                  ))}
                </div>
                <p className="meta mt-1.5" aria-live="polite">
                  Selected: <span className="text-ink">{selectedRole?.hint}</span>
                </p>
              </fieldset>

              <div>
                <label htmlFor="login-email" className="label mb-1 flex items-center gap-1.5">
                  <Mail className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
                  Email
                </label>
                <input
                  id="login-email"
                  type="email"
                  inputMode="email"
                  autoComplete="username"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  className="field field-touch"
                  placeholder="name@factory.com"
                  required
                />
              </div>

              <div>
                <label htmlFor="login-password" className="label mb-1 flex items-center gap-1.5">
                  <KeyRound className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
                  Password
                </label>
                <input
                  id="login-password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="field field-touch"
                  placeholder="Enter your password"
                  required
                />
              </div>

              {error && (
                <p
                  className="flex items-start gap-2 border border-locked bg-locked/10 p-2 text-xs text-locked"
                  role="alert"
                >
                  <AlertOctagon className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{error}</span>
                </p>
              )}

              <button
                type="submit"
                disabled={busy}
                className="btn btn-touch w-full border-ink bg-ink text-canvas hover:bg-ink hover:text-canvas"
              >
                <LogIn className="h-4 w-4" aria-hidden="true" />
                {busy ? 'Signing in...' : 'Sign in'}
              </button>
            </form>

            <div className="border-t border-line pt-3">
              <p className="label mb-2 flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-muted" aria-hidden="true" />
                Demo accounts
                <span className="ml-auto normal-case tracking-normal text-muted">
                  Password: <span className="data text-ink">{DEMO_PASSWORD}</span>
                </span>
              </p>
              <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
                {DEMO_ACCOUNTS.map((account) => (
                  <button
                    key={account.email}
                    type="button"
                    onClick={() => useAccount(account)}
                    className="border border-line bg-inset px-2 py-1.5 text-left text-[11px] text-muted transition-colors hover:bg-surface hover:text-ink"
                  >
                    <strong className="block font-cond uppercase tracking-wide text-ink">
                      {account.label}
                    </strong>
                    <span className="data break-all">{account.email}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        <p className="pb-2 text-center text-[11px] text-muted">
          Ref: OSHA 1910.147 LOTO &middot; Factory Lock maintenance control
        </p>
      </div>
    </div>
  );
}
