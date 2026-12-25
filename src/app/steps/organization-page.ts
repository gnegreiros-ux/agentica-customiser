import { Component, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import '@agentica-ds/components/agtc-button';
import '@agentica-ds/components/agtc-input';
import { AGENTICA_FORMS } from '../core/agentica-forms';
import { FieldError, StepForm } from './step-form';

@Component({
  selector: 'app-organization-page',
  imports: [ReactiveFormsModule, AGENTICA_FORMS, FieldError],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  styleUrl: './step.css',
  template: `
    <div>
      <h1 tabindex="-1">Name your design system</h1>
      <p>These names go into the file you export at the end.</p>
    </div>
    <form [formGroup]="data.form" (submit)="submit($event)" novalidate aria-label="Organization">
      <div class="group">
        <agtc-input
          formControlName="organisation"
          label="Organization"
          helper-text="Recorded in the exported file."
          required
        ></agtc-input>
        <agtc-input
          formControlName="systemName"
          label="Design system name"
          helper-text="It can't include “Agentica”, which is a trademark."
          required
        ></agtc-input>
        <agtc-input
          formControlName="prefix"
          label="Token prefix"
          helper-text="Starts the name of every token. Agentica uses agtc."
          required
        ></agtc-input>
        <agtc-input
          formControlName="decidedBy"
          label="Decided by"
          helper-text="A name or a role, kept in the decision record."
          required
        ></agtc-input>
        <p class="detail">Your choices are saved in this browser as you go.</p>
        <div><agtc-button type="submit">Continue to typography</agtc-button></div>
      </div>
    </form>
  `,
})
export class OrganizationPage extends StepForm {
  protected readonly step = 'organization';

  protected submit(event: Event): void {
    event.preventDefault();
    this.continue();
  }
}
