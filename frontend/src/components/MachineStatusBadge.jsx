import React from 'react';
import { CheckCircle2, Lock, Wrench, ShieldAlert, FileCheck, ShieldCheck } from 'lucide-react';

// Single source of truth for machine state. Colour is only ever a swatch -
// the meaning is always carried by the text label too (WCAG: never colour alone).
export const STATUS_CONFIG = {
  AVAILABLE: {
    label: 'Running',
    badgeText: 'RUNNING',
    description: 'Cleared for production operation.',
    icon: CheckCircle2,
    tone: 'running',
  },
  BREAKDOWN_REPORTED: {
    label: 'Breakdown reported',
    badgeText: 'BREAKDOWN REPORTED',
    description: 'Fault reported. Lock engagement pending.',
    icon: ShieldAlert,
    tone: 'locked',
  },
  MAINTENANCE_LOCKED: {
    label: 'Locked out',
    badgeText: 'LOCKED OUT',
    description: 'Maintenance lock active. Do not operate.',
    icon: Lock,
    tone: 'locked',
  },
  TECHNICIAN_ASSIGNED: {
    label: 'Technician assigned',
    badgeText: 'TECHNICIAN ASSIGNED',
    description: 'Technician dispatched to job card.',
    icon: Wrench,
    tone: 'repair',
  },
  UNDER_MAINTENANCE: {
    label: 'In repair',
    badgeText: 'IN REPAIR',
    description: 'Repair in progress by technician.',
    icon: Wrench,
    tone: 'repair',
  },
  REPAIR_COMPLETED: {
    label: 'Repair completed',
    badgeText: 'REPAIR COMPLETED',
    description: 'Repair done. Awaiting safety inspection.',
    icon: FileCheck,
    tone: 'inspect',
  },
  INSPECTION_REQUIRED: {
    label: 'Awaiting inspection',
    badgeText: 'AWAITING INSPECTION',
    description: 'Supervisor inspection required before release.',
    icon: ShieldAlert,
    tone: 'inspect',
  },
  INSPECTION_APPROVED: {
    label: 'Released',
    badgeText: 'RELEASED',
    description: 'Inspection passed. Cleared for production.',
    icon: ShieldCheck,
    tone: 'running',
  },
};

// Static class strings so Tailwind can see them at build time.
const TONE_SWATCH = {
  running: 'bg-running',
  locked: 'bg-locked',
  repair: 'bg-repair',
  inspect: 'bg-inspect',
};

const SIZE = {
  sm: 'h-6 px-1.5 text-[10px]',
  md: 'h-7 px-2 text-[11px]',
  lg: 'h-9 px-3 text-xs',
};

export default function MachineStatusBadge({ status, showDescription = false, size = 'md' }) {
  const config = STATUS_CONFIG[status] || STATUS_CONFIG.AVAILABLE;
  const IconComponent = config.icon;

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <span className={`chip ${SIZE[size] || SIZE.md}`}>
        <span className={`swatch ${TONE_SWATCH[config.tone]}`} aria-hidden="true" />
        <IconComponent className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
        <span>{config.badgeText}</span>
      </span>
      {showDescription && (
        <span className="text-[11px] text-muted">{config.description}</span>
      )}
    </span>
  );
}
