import React, { useCallback, useState } from 'react';
import { QrCode, Search, Camera, PlusCircle, XCircle } from 'lucide-react';
import QrScanner from './QrScanner';
import { fetchApi } from '../api/client';
import { useAuth } from '../context/AuthContext';

const CRITICALITY_OPTIONS = ['HIGH', 'MEDIUM', 'LOW'];

/**
 * Reads a machine ID out of whatever the QR tag encodes:
 * a raw ID ("CNC-07"), a JSON payload ({"machineId":"CNC-07"}), or a URL.
 */
export function parseQrPayload(raw) {
  const text = String(raw || '').trim();
  if (!text) return '';

  if (text.startsWith('{')) {
    try {
      const obj = JSON.parse(text);
      const id = obj.machineId || obj.machineID || obj.id || obj.machine;
      if (id) return String(id).trim().toUpperCase();
    } catch {
      // Not valid JSON. Fall through and use the raw value.
    }
  }

  if (/^https?:\/\//i.test(text)) {
    try {
      const url = new URL(text);
      const fromQuery =
        url.searchParams.get('machineId') ||
        url.searchParams.get('machine') ||
        url.searchParams.get('id');
      if (fromQuery) return fromQuery.trim().toUpperCase();

      const segments = url.pathname.split('/').filter(Boolean);
      if (segments.length) {
        return decodeURIComponent(segments[segments.length - 1]).trim().toUpperCase();
      }
    } catch {
      // Not a valid URL. Fall through and use the raw value.
    }
  }

  return text.toUpperCase();
}

export default function DualMachineLookup({ machines = [], onSelectMachine }) {
  const { refreshData } = useAuth();
  const [searchQuery, setSearchQuery] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [isScannerOpen, setIsScannerOpen] = useState(false);

  const [registerMachineId, setRegisterMachineId] = useState('');
  const [registerForm, setRegisterForm] = useState({ name: '', category: '', lineLocation: '', criticality: 'MEDIUM' });
  const [registerError, setRegisterError] = useState('');
  const [isRegistering, setIsRegistering] = useState(false);

  const selectExisting = (machine) => {
    setErrorMsg('');
    setRegisterMachineId('');
    onSelectMachine(machine);
  };

  const handleManualSearch = async (e) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setErrorMsg('');
    setRegisterMachineId('');

    try {
      const found = await fetchApi(`/machines/lookup/${encodeURIComponent(searchQuery.trim())}`);
      selectExisting(found);
    } catch (err) {
      setErrorMsg(`No machine found for '${searchQuery.trim().toUpperCase()}'. Scan its QR tag to register it, or check the ID.`);
    }
  };

  const handleDecoded = useCallback(async (raw) => {
    setIsScannerOpen(false);
    setErrorMsg('');
    setRegisterMachineId('');

    const query = parseQrPayload(raw);
    if (!query) {
      setErrorMsg('The scanned QR code did not contain a machine ID.');
      return;
    }

    try {
      const found = await fetchApi(`/machines/lookup/${encodeURIComponent(query)}`);
      selectExisting(found);
    } catch (err) {
      setRegisterMachineId(query);
      setRegisterForm({ name: '', category: '', lineLocation: '', criticality: 'MEDIUM' });
      setRegisterError('');
    }
  }, [onSelectMachine]);

  const handleRegisterSubmit = async (e) => {
    e.preventDefault();
    if (!registerMachineId) return;
    setIsRegistering(true);
    setRegisterError('');

    try {
      const res = await fetchApi('/machines', {
        method: 'POST',
        body: JSON.stringify({ machineId: registerMachineId, ...registerForm })
      });
      await refreshData();
      setRegisterMachineId('');
      onSelectMachine(res.machine);
    } catch (err) {
      setRegisterError(err.message || 'Could not register machine.');
    } finally {
      setIsRegistering(false);
    }
  };

  return (
    <div className="panel">
      <div className="panel-h">
        <div>
          <h2 className="panel-title flex items-center gap-2">
            <QrCode className="h-4 w-4 text-accent" aria-hidden="true" />
            Machine identification
          </h2>
          <p className="mt-0.5 text-[11px] text-muted">
            Scan the QR tag on the equipment, or enter the machine ID printed on it.
          </p>
        </div>
        <span className="chip">Dual lookup</span>
      </div>

      <div className="grid grid-cols-1 gap-3 p-3 md:grid-cols-2">
        {/* Option A: Camera QR scan. Selects a known machine or opens registration for a new one. */}
        <div className="flex flex-col justify-between border border-line bg-inset p-4">
          <div>
            <div className="label flex items-center gap-2">
              <Camera className="h-4 w-4 text-accent" aria-hidden="true" />
              Option A - Scan QR tag
            </div>
            <p className="mt-2 text-xs text-muted">
              Open the camera and scan the machine QR tag. Known machines are selected automatically; a
              new tag opens a registration form.
            </p>
          </div>

          <button type="button" onClick={() => setIsScannerOpen(true)} className="btn btn-primary mt-4 w-full">
            <QrCode className="h-4 w-4" aria-hidden="true" />
            Scan QR code
          </button>
        </div>

        {/* Option B: Manual machine ID search. */}
        <div className="border border-line bg-inset p-4">
          <div className="label flex items-center gap-2">
            <Search className="h-4 w-4 text-accent" aria-hidden="true" />
            Option B - Manual ID search
          </div>
          <p className="mt-2 text-xs text-muted">
            For devices without camera access. Type the visible ID (for example{' '}
            <code className="data text-ink">CNC-07</code>).
          </p>

          <form onSubmit={handleManualSearch} className="mt-3 flex gap-2">
            <input
              type="text"
              placeholder="Enter machine ID (e.g. CNC-07)"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="field flex-1"
              aria-label="Machine ID"
            />
            <button type="submit" className="btn">Search</button>
          </form>

          {errorMsg && (
            <p className="mt-2 text-[11px] text-locked" role="alert">{errorMsg}</p>
          )}
        </div>
      </div>

      {/* Registration panel: shown when a scanned ID does not match an existing machine */}
      {registerMachineId && (
        <div className="border-t border-line bg-inset p-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="flex items-center gap-2 font-cond text-sm font-bold uppercase tracking-wide text-ink">
                <PlusCircle className="h-4 w-4 text-accent" aria-hidden="true" />
                Register new machine
              </h3>
              <p className="mt-0.5 text-xs text-muted">
                No machine matches <strong className="data text-ink">{registerMachineId}</strong>. Enter its details to register it.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setRegisterMachineId('')}
              className="btn btn-ghost h-8 w-8 px-0"
              aria-label="Cancel registration"
            >
              <XCircle className="h-4 w-4" />
            </button>
          </div>

          <form onSubmit={handleRegisterSubmit} className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="reg-machine-id" className="label mb-1">Machine ID (from QR tag)</label>
              <input id="reg-machine-id" type="text" value={registerMachineId} readOnly className="field data" />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="reg-name" className="label mb-1">Machine name</label>
              <input
                id="reg-name"
                type="text"
                required
                placeholder="e.g. 5-Axis CNC Milling Lathe"
                value={registerForm.name}
                onChange={(e) => setRegisterForm((f) => ({ ...f, name: e.target.value }))}
                className="field"
              />
            </div>

            <div>
              <label htmlFor="reg-category" className="label mb-1">Category</label>
              <input
                id="reg-category"
                type="text"
                required
                placeholder="e.g. CNC"
                value={registerForm.category}
                onChange={(e) => setRegisterForm((f) => ({ ...f, category: e.target.value }))}
                className="field"
              />
            </div>

            <div>
              <label htmlFor="reg-location" className="label mb-1">Line / location</label>
              <input
                id="reg-location"
                type="text"
                required
                placeholder="e.g. Line 1 - Machine Shop"
                value={registerForm.lineLocation}
                onChange={(e) => setRegisterForm((f) => ({ ...f, lineLocation: e.target.value }))}
                className="field"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="reg-criticality" className="label mb-1">Criticality</label>
              <select
                id="reg-criticality"
                value={registerForm.criticality}
                onChange={(e) => setRegisterForm((f) => ({ ...f, criticality: e.target.value }))}
                className="field"
              >
                {CRITICALITY_OPTIONS.map((level) => (
                  <option key={level} value={level}>{level}</option>
                ))}
              </select>
            </div>

            {registerError && (
              <p className="text-[11px] text-locked sm:col-span-2" role="alert">{registerError}</p>
            )}

            <div className="flex justify-end gap-2 pt-1 sm:col-span-2">
              <button type="button" onClick={() => setRegisterMachineId('')} className="btn">
                Cancel
              </button>
              <button type="submit" disabled={isRegistering} className="btn btn-primary">
                {isRegistering ? 'Registering...' : 'Register machine'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Quick select from the loaded machine list */}
      <div className="border-t border-line p-3">
        <span className="label mb-2">Quick select factory equipment</span>
        <div className="flex flex-wrap gap-2">
          {machines.map((m) => (
            <button
              key={m.machineId}
              onClick={() => selectExisting(m)}
              className="chip h-8 hover:bg-surface"
            >
              <span
                className={`swatch ${m.status === 'AVAILABLE' ? 'bg-running' : 'bg-locked'}`}
                aria-hidden="true"
              />
              <span className="data font-bold">{m.machineId}</span>
              <span className="text-muted">({m.category})</span>
            </button>
          ))}
        </div>
      </div>

      <QrScanner
        isOpen={isScannerOpen}
        onDecode={handleDecoded}
        onClose={() => setIsScannerOpen(false)}
      />
    </div>
  );
}
