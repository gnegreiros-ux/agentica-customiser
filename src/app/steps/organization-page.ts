import { Component, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import '@agentica-ds/components/agtc-button';
import '@agentica-ds/components/agtc-input';
import { AGENTICA_FORMS } from '../core/agentica-forms';
import { pathHint } from '../core/local-file';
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
      <p>The agent uses this to turn your copy of Agentica into your own design system.</p>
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
          hint="SVG or PNG, up to 500 KB. It replaces Agentica's logo."
          accept=".svg,.png"
          [fileName]="data.logos().logo?.name ?? ''"
          [error]="data.errors().logo ?? ''"
          (picked)="data.pickLogo('logo', $event)"
        />
        @if (data.logos().logo; as logo) {
          <agtc-input
            formControlName="logoPath"
            label="Location of the logo"
            [attr.helper-text]="pathHint(logo.name)"
            required
          ></agtc-input>
          <p class="detail">
            The agent copies the logo from there. A browser can't see where your files are.
          </p>
          <div>
            <agtc-button variant="ghost" (agtc-click)="removeLogo('logo')">Remove logo</agtc-button>
          </div>
          <app-file-field
            label="Logo for the dark theme (optional)"
            hint="Without it, both themes use the same logo. Switch to Dark to check it."
            accept=".svg,.png"
            [fileName]="data.logos().logoDark?.name ?? ''"
            [error]="data.errors().logoDark ?? ''"
            (picked)="data.pickLogo('logoDark', $event)"
          />
          @if (data.logos().logoDark; as dark) {
            <agtc-input
              formControlName="logoDarkPath"
              label="Location of the dark logo"
              [attr.helper-text]="pathHint(dark.name)"
              required
            ></agtc-input>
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
        <agtc-input
          formControlName="leadName"
          label="Person responsible for the design system"
          helper-text="Named in each decision record."
          required
        ></agtc-input>
        <agtc-input
          formControlName="leadTitle"
          label="Their title"
          helper-text="For example Head of design."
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
  protected readonly pathHint = pathHint;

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
