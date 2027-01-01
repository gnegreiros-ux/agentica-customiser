import { Component, computed, CUSTOM_ELEMENTS_SCHEMA, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Ramp } from '../color/ramp';
import { Customisation } from './customisation';
import { outcomes } from './outcome';
import { positionOf, STEP_LIST, StepId } from './steps';

// Agentica has no stepper yet. This one is provisional and built only from its tokens: the need
// and the contract are in docs/gaps/stepper.md.
@Component({
  selector: 'app-stepper',
  imports: [Ramp, RouterLink],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  templateUrl: './stepper.html',
  styleUrl: './stepper.css',
})
export class Stepper {
  readonly current = input.required<StepId>();
  private readonly data = inject(Customisation);

  /** What was decided so far: the steps read as a summary of the system being made. */
  private readonly outcomes = computed(() =>
    outcomes({
      name: this.data.organisation(),
      font: this.data.choice(),
      selection: this.data.selection(),
      palette: this.data.palette(),
      prefix: this.data.prefix(),
      decisions: this.data.changes().length,
    }),
  );

  protected readonly items = computed(() =>
    STEP_LIST.map((step, index) => {
      const position = positionOf(step.id);
      const open = step.available && position <= this.data.reached();
      const passed = step.available && position < this.data.reached();
      const wrong = passed && !this.data.isValid(step.id);
      const outcome = open ? this.outcomes()[step.id] : null;
      const base = { ...step, number: index + 1, open, outcome };
      if (step.id === this.current()) return { ...base, status: 'current', icon: '', note: '' };
      if (wrong)
        return { ...base, status: 'error', icon: 'triangle-alert', note: 'needs a correction' };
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
