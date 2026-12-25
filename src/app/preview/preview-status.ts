import { Injectable, signal } from '@angular/core';

/** What the preview reports about the typeface it was asked to show. */
@Injectable({ providedIn: 'root' })
export class PreviewStatus {
  readonly message = signal('');
  readonly failed = signal(false);
}
