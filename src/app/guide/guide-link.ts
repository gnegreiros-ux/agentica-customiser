import { Directive, inject, input } from '@angular/core';
import { Router } from '@angular/router';

/** An agtc-link inside the app. A reload would lose the font files picked in the Typography step. */
@Directive({
  selector: 'agtc-link[to]',
  host: { '[attr.href]': 'to()', '(click)': 'open($event)' },
})
export class GuideLink {
  readonly to = input.required<string>();
  private readonly router = inject(Router);

  protected open(event: MouseEvent): void {
    if (event.ctrlKey || event.metaKey || event.shiftKey) return; // new tab or window
    event.preventDefault();
    void this.router.navigateByUrl(this.to());
  }
}
