import { effect, Injectable, signal } from '@angular/core';
import { Theme } from '../preview/preview-message';
import { detailOf } from './detail';

/** Theme of the app, shared by the steps and the guide. The preview has its own document. */
@Injectable({ providedIn: 'root' })
export class AppTheme {
  readonly options = [
    { value: 'light', label: 'Light' },
    { value: 'dark', label: 'Dark' },
  ];
  readonly value = signal<Theme>('light');

  constructor() {
    effect(() => document.documentElement.setAttribute('data-theme', this.value()));
  }

  pick(event: Event): void {
    this.value.set(detailOf<{ value: Theme }>(event).value);
  }
}
