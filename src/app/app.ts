import {
  ApplicationConfig,
  Component,
  inject,
  provideBrowserGlobalErrorListeners,
  Type,
} from '@angular/core';
// Other components draw their icons with agtc-icon but do not register it.
import '@agentica-ds/components/agtc-icon';
import { CanActivateFn, provideRouter, Router, RouterOutlet, Routes } from '@angular/router';
import { Customisation } from './steps/customisation';
import { positionOf, STEP_LIST, stepAt, StepId } from './steps/steps';

/** A step opens once the ones before it are complete. Otherwise, back to the furthest one reached. */
const reached =
  (id: StepId): CanActivateFn =>
  () => {
    const furthest = inject(Customisation).reached();
    return positionOf(id) <= furthest || inject(Router).createUrlTree(['/', stepAt(furthest).id]);
  };

const PAGES: Partial<Record<StepId, () => Promise<Type<unknown>>>> = {
  organization: () => import('./steps/organization-page').then((m) => m.OrganizationPage),
  typography: () => import('./steps/typography-page').then((m) => m.TypographyPage),
  palette: () => import('./steps/palette-page').then((m) => m.PalettePage),
  roles: () => import('./steps/roles-page').then((m) => m.RolesPage),
  names: () => import('./steps/names-page').then((m) => m.NamesPage),
  review: () => import('./steps/review-page').then((m) => m.ReviewPage),
};

// `preview` is loaded inside an iframe by PreviewFrame: it needs its own document (see there).
const routes: Routes = [
  { path: 'preview', loadComponent: () => import('./preview/preview-page').then((m) => m.PreviewPage) },
  {
    path: '',
    loadComponent: () => import('./steps/shell').then((m) => m.Shell),
    children: [
      ...STEP_LIST.filter((step) => step.available).map(({ id, label }) => ({
        path: id,
        title: `${label} - Customize Agentica`,
        loadComponent: PAGES[id],
        canActivate: [reached(id)],
      })),
      { path: '**', redirectTo: 'organization' },
    ],
  },
];

export const appConfig: ApplicationConfig = {
  providers: [provideBrowserGlobalErrorListeners(), provideRouter(routes)],
};

@Component({ selector: 'app-root', imports: [RouterOutlet], template: '<router-outlet />' })
export class App {}
