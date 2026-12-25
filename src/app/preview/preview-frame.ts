import { Component, effect, ElementRef, input, output, signal, viewChild } from '@angular/core';
import { FontChoice } from '../font/font-choice';
import { Sizes } from '../scale/type-scale';
import {
  Identity,
  PreviewColors,
  PreviewEvent,
  PreviewState,
  TokenName,
  Theme,
  View,
} from './preview-message';

// WHY an iframe: semantic tokens are declared on :root as var(--agtc-primitive-…) and are
// resolved there. Overriding a primitive on a <section> changes nothing below it. A separate
// document has its own :root, and leaves the font of the application itself untouched.
@Component({
  selector: 'app-preview-frame',
  template: `<iframe #frame src="preview" title="Preview of your design system"></iframe>`,
  styles: `
    :host,
    iframe {
      display: block;
      width: 100%;
      height: 100%;
    }
    iframe {
      border: 0;
      background: var(--agtc-semantic-color-background-page);
    }
  `,
  host: { '(window:message)': 'receive($event)' },
})
export class PreviewFrame {
  readonly font = input.required<FontChoice>();
  readonly sizes = input.required<Sizes>();
  readonly identity = input.required<Identity>();
  readonly colors = input.required<PreviewColors>();
  readonly names = input.required<readonly TokenName[]>();
  readonly view = input.required<View>();
  readonly theme = input.required<Theme>();
  readonly shown = output<{ family: string; loaded: boolean }>();

  private readonly frame = viewChild.required<ElementRef<HTMLIFrameElement>>('frame');
  private readonly ready = signal(false);

  constructor() {
    effect(() => {
      if (!this.ready()) return;
      const state: PreviewState = {
        type: 'preview-state',
        font: this.font(),
        sizes: this.sizes(),
        identity: this.identity(),
        colors: this.colors(),
        names: this.names(),
        view: this.view(),
        theme: this.theme(),
      };
      this.frame().nativeElement.contentWindow?.postMessage(state, location.origin);
    });
  }

  protected receive(event: MessageEvent<PreviewEvent>): void {
    if (event.origin !== location.origin) return;
    if (event.source !== this.frame().nativeElement.contentWindow) return;
    if (event.data.type === 'preview-ready') this.ready.set(true);
    if (event.data.type === 'preview-font') this.shown.emit(event.data);
  }
}
