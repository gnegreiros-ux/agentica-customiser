import { DestroyRef, Directive, ElementRef, inject } from '@angular/core';

/**
 * On a phone, agtc-table scrolls sideways but the keyboard cannot reach it in every browser. Its scroll
 * area takes the focus while it overflows. To remove once Agentica does it.
 */
@Directive({ selector: 'agtc-table' })
export class ScrollableTable {
  constructor() {
    const table =
      inject<ElementRef<HTMLElement & { updateComplete: Promise<unknown>; caption: string }>>(
        ElementRef,
      ).nativeElement;
    const observer = new ResizeObserver(([{ target }]) => {
      const overflows = target.scrollWidth > target.clientWidth;
      const attributes = { tabindex: '0', role: 'region', 'aria-label': table.caption };
      for (const [name, value] of Object.entries(attributes)) {
        if (overflows) target.setAttribute(name, value);
        else target.removeAttribute(name);
      }
    });
    inject(DestroyRef).onDestroy(() => observer.disconnect());
    void table.updateComplete.then(() => {
      const area = table.shadowRoot?.querySelector('.scroll');
      if (area) observer.observe(area);
    });
  }
}
