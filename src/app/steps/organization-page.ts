import { Component, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import '@agentica-ds/components/agtc-button';
import '@agentica-ds/components/agtc-input';
import { AGENTICA_FORMS } from '../core/agentica-forms';
import { Logos } from '../core/logo';
import { FileField } from '../font/file-field';
import { FieldError, StepForm } from './step-form';

@Component({
  selector: 'app-organization-page',
  imports: [ReactiveFormsModule, AGENTICA_FORMS, FieldError, FileField],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  styleUrl: './step.css',
  template: `
    <div>
      <h1 tabindex="-1">Identify your organization</h1>
      <p>Your name, logo and prefix replace Agentica's. Watch them land in the preview.</p>
    </div>
    <form [formGroup]="data.form" (submit)="submit($event)" novalidate aria-label="Organization">
      <div class="group">
        <agtc-input
          formControlName="organisation"
          label="Organization"
          helper-text="Your design system takes this name. It can't include “Agentica”."
          required
        ></agtc-input>
        <app-file-field
          label="Logo (optional)"
          hint="SVG, PNG or JPG, up to 500 KB. It replaces Agentica's logo."
          accept=".svg,.png,.jpg,.jpeg"
          [fileName]="data.logos().logo?.name ?? ''"
          [error]="data.errors().logo ?? ''"
          (picked)="data.pickLogo('logo', $event)"
        />
        @if (data.logos().logo; as logo) {
          <p class="detail">
            Your logo stays on this computer. Don't move or change it until the agent has finished.
          </p>
          <div>
            <agtc-button variant="ghost" (agtc-click)="removeLogo('logo')">Remove logo</agtc-button>
          </div>
          <app-file-field
            label="Logo for the dark theme (optional)"
            hint="Without it, both themes use the same logo. A JPG keeps its background. Switch to Dark to check it."
            accept=".svg,.png,.jpg,.jpeg"
            [fileName]="data.logos().logoDark?.name ?? ''"
            [error]="data.errors().logoDark ?? ''"
            (picked)="data.pickLogo('logoDark', $event)"
          />
          @if (data.logos().logoDark; as dark) {
            <div>
              <agtc-button variant="ghost" (agtc-click)="removeLogo('logoDark')">
                Remove dark logo
              </agtc-button>
            </div>
          }
        }
        <agtc-input
          formControlName="prefix"
          label="Token prefix"
          helper-text="Starts the name of every token. Agentica uses agtc."
          required
        ></agtc-input>
      </div>
      <div class="group">
        <div>
          <h2>Who decides</h2>
          <p>The agent names this person in every decision it records.</p>
        </div>
        <agtc-input
          formControlName="leadName"
          label="Person responsible for the design system"
          required
        ></agtc-input>
        <agtc-input
          formControlName="leadTitle"
          label="Their title"
          helper-text="For example Head of design."
          required
        ></agtc-input>
        <p class="detail">Your choices are saved in this browser as you go.</p>
      </div>
      <div class="actions"><agtc-button type="submit">Continue to typography</agtc-button></div>
    </form>
  `,
})
export class OrganizationPage extends StepForm {
  protected readonly step = 'organization';

  protected removeLogo(slot: keyof Logos): void {
    this.data.removeLogo(slot);
    // The button that was pressed is about to disappear.
    const fields = this.host.querySelectorAll<HTMLElement>('app-file-field input');
    fields[slot === 'logo' ? 0 : 1]?.focus();
  }

  protected submit(event: Event): void {
    event.preventDefault();
    this.continue();
  }
}
