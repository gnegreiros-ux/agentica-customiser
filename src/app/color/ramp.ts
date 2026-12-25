import { Component, input } from '@angular/core';

// Agentica has no color swatch. See docs/gaps/color-swatch.md. The colors are data chosen by the
// organization: this is the only place, with the preview, where a raw value reaches a style.
@Component({
  selector: 'app-ramp',
  template: `
    @for (color of colors(); track $index) {
      <span [style.background-color]="color"></span>
    }
  `,
  styles: `
    :host {
      display: flex;
      overflow: hidden;
      box-sizing: border-box;
      height: var(--agtc-semantic-icon-size-control);
      border: 1px solid var(--agtc-semantic-color-border-strong);
      border-radius: var(--agtc-semantic-radius-control-tight);
    }
    span {
      flex: 1;
    }
  `,
  host: { 'aria-hidden': 'true' },
})
export class Ramp {
  readonly colors = input.required<readonly string[]>();
}
