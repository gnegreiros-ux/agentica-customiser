import { Type } from '@angular/core';

export interface Topic {
  /** Path under /guide. Empty for the first page. */
  readonly path: string;
  readonly label: string;
  readonly page: () => Promise<Type<unknown>>;
}

export const TOPICS: readonly Topic[] = [
  {
    path: '',
    label: 'Overview',
    page: () => import('./overview-page').then((m) => m.OverviewPage),
  },
  {
    path: 'decisions',
    label: 'Decisions (ADRs)',
    page: () => import('./decisions-page').then((m) => m.DecisionsPage),
  },
  {
    path: 'rules',
    label: 'Governance rules',
    page: () => import('./rules-page').then((m) => m.RulesPage),
  },
  {
    path: 'agents',
    label: 'AI agents',
    page: () => import('./agents-page').then((m) => m.AgentsPage),
  },
  {
    path: 'license',
    label: 'Name and license',
    page: () => import('./license-page').then((m) => m.LicensePage),
  },
  {
    path: 'changes',
    label: 'Everything you can change',
    page: () => import('./changes-page').then((m) => m.ChangesPage),
  },
];
