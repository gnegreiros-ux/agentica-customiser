import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { Customisation } from './customisation';
import { positionOf, STEP_LIST, StepId } from './steps';

// Agentica has no stepper yet. This one is provisional and built only from its tokens: the need
// and the contract are in docs/gaps/stepper.md.
@Component({
  selector: 'app-stepper',
  imports: [RouterLink],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: `
    <nav aria-label="Steps">
      <p class="summary" aria-hidden="true">{{ summary() }}</p>
      <ol>
        @for (item of items(); track item.id) {
          <li [class]="item.status">
            @if (item.open) {
              <a [routerLink]="['/', item.id]" [attr.aria-current]="item.id === current() ? 'step' : null">
                <span class="mark" aria-hidden="true">
                  @if (item.icon) {
                    <agtc-icon [attr.name]="item.icon" size="inline" decorative></agtc-icon>
                  } @else {
                    {{ item.number }}
                  }
                </span>
                <span class="label">{{ item.label }}</span>
                @if (item.note) {
                  <span class="visually-hidden"> ({{ item.note }})</span>
                }
              </a>
            } @else {
              <span class="closed" [class.unavailable]="!item.available">
                <span class="mark" aria-hidden="true">{{ item.number }}</span>
                <span class="label">{{ item.label }}</span>
                <span class="visually-hidden"> ({{ item.note }})</span>
              </span>
            }
          </li>
        }
      </ol>
    </nav>
  `,
  styleUrl: './stepper.css',
})
export class Stepper {
  readonly current = input.required<StepId>();
  private readonly data = inject(Customisation);

  protected readonly items = computed(() =>
    STEP_LIST.map((step, index) => {
      const position = positionOf(step.id);
      const open = step.available && position <= this.data.reached();
      const passed = step.available && position < this.data.reached();
      const wrong = passed && !this.data.isValid(step.id);
      const base = { ...step, number: index + 1, open };
      if (step.id === this.current()) return { ...base, status: 'current', icon: '', note: '' };
      if (wrong) return { ...base, status: 'error', icon: 'triangle-alert', note: 'needs a correction' };
      if (passed) return { ...base, status: 'complete', icon: 'check', note: 'complete' };
      const note = step.available ? 'not started' : 'not available yet';
      return { ...base, status: 'upcoming', icon: '', note };
    }),
  );
  protected readonly summary = computed(() => {
    const index = STEP_LIST.findIndex((step) => step.id === this.current());
    return `Step ${index + 1} of ${STEP_LIST.length}: ${STEP_LIST[index].label}`;
  });
}
