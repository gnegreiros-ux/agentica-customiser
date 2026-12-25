import { afterNextRender, Directive, effect, ElementRef, inject, Injector, input } from '@angular/core';
import { Router } from '@angular/router';
import { Customisation, Errors } from './customisation';
import { positionOf, stepAt, StepId } from './steps';

/** Agentica's text field, checkbox and links do not delegate focus to their inner element. */
export function focusOn(field: HTMLElement | null | undefined): void {
  (
    field?.shadowRoot?.querySelector<HTMLElement>('input, a') ??
    field?.querySelector<HTMLElement>('input, [tabindex="0"]') ??
    field
  )?.focus();
}

/** Shows the error of a field, found by its form name. */
@Directive({ selector: 'agtc-input[formControlName]' })
export class FieldError {
  readonly formControlName = input.required<string>();

  constructor() {
    const field = inject<ElementRef<HTMLElement & { invalid: boolean; errorMessage: string }>>(ElementRef);
    const { errors } = inject(Customisation);
    effect(() => {
      const message = errors()[this.formControlName() as keyof Errors] ?? '';
      field.nativeElement.errorMessage = message;
      field.nativeElement.invalid = !!message;
      field.nativeElement.toggleAttribute('data-invalid', !!message);
    });
  }
}

/** An agtc-link that changes step without reloading the page. */
@Directive({
  selector: 'agtc-link[step]',
  host: { '[attr.href]': '"/" + step()', '(click)': 'open($event)' },
})
export class StepLink {
  readonly step = input.required<StepId>();
  private readonly router = inject(Router);

  protected open(event: MouseEvent): void {
    if (event.ctrlKey || event.metaKey || event.shiftKey) return; // new tab or window
    event.preventDefault();
    void this.router.navigate(['/', this.step()]);
  }
}

/** What the steps have in common: they check their fields, then open the next one. */
@Directive()
export abstract class StepForm {
  protected abstract readonly step: StepId;
  protected readonly data = inject(Customisation);
  protected readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);

  protected continue(): void {
    const errors = this.data.validate(this.step);
    if (Object.keys(errors).length) {
      this.data.errors.set(errors);
      this.focusFirstError();
      return;
    }
    this.data.complete(this.step);
    void this.router.navigate(['/', stepAt(positionOf(this.step) + 1).id]);
  }

  protected focusFirstError(): void {
    afterNextRender(() => focusOn(this.host.querySelector<HTMLElement>('[data-invalid]')), {
      injector: this.injector,
    });
  }
}
