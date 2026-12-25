export type StepId = 'organization' | 'typography' | 'palette' | 'roles' | 'names' | 'review';

export interface Step {
  readonly id: StepId;
  readonly label: string;
  /** False while the step is not built: it is shown, but skipped. */
  readonly available: boolean;
}

export const STEP_LIST: readonly Step[] = [
  { id: 'organization', label: 'Organization', available: true },
  { id: 'typography', label: 'Typography', available: true },
  { id: 'palette', label: 'Palette', available: false },
  { id: 'roles', label: 'Color roles', available: false },
  { id: 'names', label: 'Token names', available: false },
  { id: 'review', label: 'Review and export', available: true },
];

const available = STEP_LIST.filter((step) => step.available);

/** Position among the steps that can be opened. */
export const positionOf = (id: StepId): number => available.findIndex((step) => step.id === id);
export const stepAt = (position: number): Step =>
  available[Math.max(0, Math.min(position, available.length - 1))];
export const lastPosition = available.length - 1;
