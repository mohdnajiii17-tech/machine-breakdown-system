import React from 'react';
import { AlertCircle, Volume2, Activity, Thermometer, Droplet, PowerOff } from 'lucide-react';

// Fault categories. IDs are sent to the API as reportedSymptom - do not rename.
export const SYMPTOMS_LIST = [
  {
    id: 'STOPPED',
    label: 'Machine stopped',
    icon: PowerOff,
    description: 'Equipment halted unexpectedly during operation.',
  },
  {
    id: 'VIBRATION',
    label: 'Excessive vibration',
    icon: Activity,
    description: 'Shaking or mechanical oscillation above normal.',
  },
  {
    id: 'NOISE',
    label: 'Unusual noise',
    icon: Volume2,
    description: 'Bearing screech, gear grinding, metallic knocking.',
  },
  {
    id: 'OVERHEATING',
    label: 'Overheating',
    icon: Thermometer,
    description: 'Motor casing hot or temperature alarm active.',
  },
  {
    id: 'LEAKAGE',
    label: 'Fluid leakage',
    icon: Droplet,
    description: 'Oil, coolant, or hydraulic fluid dripping.',
  },
  {
    id: 'ELECTRICAL',
    label: 'Electrical fault',
    icon: AlertCircle,
    description: 'Breaker trip, spark, or PLC error code.',
  },
];

export default function SymptomPicker({ selectedSymptom, onSelectSymptom }) {
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="label flex items-center gap-1.5">
          <AlertCircle className="h-4 w-4 text-accent" aria-hidden="true" />
          Fault category
        </span>
        <span className="text-[11px] text-muted">No technical diagnosis required</span>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3" role="radiogroup" aria-label="Fault category">
        {SYMPTOMS_LIST.map(sym => {
          const IconComponent = sym.icon;
          const isSelected = selectedSymptom === sym.id;

          return (
            <button
              key={sym.id}
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={() => onSelectSymptom(sym.id)}
              className={`flex min-h-[56px] w-full items-start gap-3 border p-3 text-left transition-colors ${
                isSelected ? 'border-accent bg-accent/10' : 'border-line bg-panel hover:bg-surface'
              }`}
            >
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center border ${
                  isSelected ? 'border-accent text-accent' : 'border-line text-muted'
                }`}
              >
                <IconComponent className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block font-cond text-sm font-semibold uppercase tracking-wide text-ink">
                  {sym.label}
                </span>
                <span className="mt-0.5 block text-[11px] text-muted">{sym.description}</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
