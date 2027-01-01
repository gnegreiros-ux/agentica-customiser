export type StepId = 'organization' | 'typography' | 'palette' | 'roles' | 'names' | 'review';

export interface Step {
  readonly id: StepId;
  readonly label: string;
  /** What the person does there, in one sentence. */
  readonly about: string;
  /** False while the step is not built: it is shown, but skipped. */
  readonly available: boolean;
}

export const STEP_LIST: readonly Step[] = [
  {
    id: 'organization',
    label: 'Organization',
    about: "Your name and logo replace Agentica's.",
    available: true,
  },
  {
    id: 'typography',
    label: 'Typography',
    about: 'One typeface and one ratio set all eleven text sizes.',
    available: true,
  },
  {
    id: 'palette',
    label: 'Palette',
    about: 'From Radix, Tailwind, Material or your own file.',
    available: true,
  },
  {
    id: 'roles',
    label: 'Color roles',
    about: 'Measure the contrast and adjust the colors you want.',
    available: true,
  },
  {
    id: 'names',
    label: 'Token names',
    about: 'Your prefix, and a second name if your team needs one.',
    available: true,
  },
  {
    id: 'review',
    label: 'Review and export',
    about: 'Look at the whole, give your reasons, export the file.',
    available: true,
  },
];

const available = STEP_LIST.filter((step) => step.available);

/** Position among the steps that can be opened. */
export const positionOf = (id: StepId): number => available.findIndex((step) => step.id === id);
export const stepAt = (position: number): Step =>
  available[Math.max(0, Math.min(position, available.length - 1))];
export const lastPosition = available.length - 1;
