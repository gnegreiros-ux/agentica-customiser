import { ApplicationConfig, Component, provideBrowserGlobalErrorListeners } from '@angular/core';
// Other components draw their icons with agtc-icon but do not register it.
import '@agentica-ds/components/agtc-icon';
import { provideRouter, RouterOutlet, Routes } from '@angular/router';

// `preview` is loaded inside an iframe by PreviewFrame: it needs its own document (see there).
const routes: Routes = [
  { path: '', loadComponent: () => import('./font/font-page').then((m) => m.FontPage) },
  { path: 'preview', loadComponent: () => import('./preview/preview-page').then((m) => m.PreviewPage) },
  { path: '**', redirectTo: '' },
];

export const appConfig: ApplicationConfig = {
  providers: [provideBrowserGlobalErrorListeners(), provideRouter(routes)],
};

@Component({ selector: 'app-root', imports: [RouterOutlet], template: '<router-outlet />' })
export class App {}
