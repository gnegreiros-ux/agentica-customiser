import { Component, computed, CUSTOM_ELEMENTS_SCHEMA, inject } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import '@agentica-ds/components/agtc-banner';
import '@agentica-ds/components/agtc-button';
import '@agentica-ds/components/agtc-icon';
import '@agentica-ds/components/agtc-input';
import '@agentica-ds/components/agtc-link';
import '@agentica-ds/components/agtc-radio';
import '@agentica-ds/components/agtc-radio-group';
import { AGENTICA_FORMS } from '../core/agentica-forms';
import { pathHint } from '../core/local-file';
import { FileField } from '../font/file-field';
import { DEFAULT_FAMILY } from '../font/font-choice';
import { PreviewStatus } from '../preview/preview-status';
import { AGENTICA_BASE, AGENTICA_RATIO } from '../scale/type-scale';
import { DEFAULT, FILE, GOOGLE, LUCIDE, ScaleField, UNDECIDED } from './customisation';
import { FieldError, focusOn, StepForm, StepLink } from './step-form';

@Component({
  selector: 'app-typography-page',
  imports: [ReactiveFormsModule, AGENTICA_FORMS, FieldError, FileField, StepLink],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  templateUrl: './typography-page.html',
  styleUrl: './step.css',
})
export class TypographyPage extends StepForm {
  protected readonly step = 'typography';
  protected readonly values = {
    default: DEFAULT,
    google: GOOGLE,
    file: FILE,
    lucide: LUCIDE,
    undecided: UNDECIDED,
  };
  /** A few Lucide icons, to know what is kept. */
  protected readonly icons = ['search', 'calendar', 'user', 'bell', 'settings', 'heart', 'trash-2'];
  protected readonly defaultFamily = DEFAULT_FAMILY;
  protected readonly pathHint = pathHint;
  protected readonly preview = inject(PreviewStatus);
  protected readonly sizes = computed(() => this.data.scale().sizes);

  protected async loadGoogle(): Promise<void> {
    await this.data.searchGoogle();
    if (this.data.errors().googleName) this.focusFirstError();
  }

  protected checkScale(field: ScaleField): void {
    const { [field]: error } = this.data.scaleErrors();
    if (error) this.data.setError(field, error);
  }

  protected resetScale(): void {
    this.data.form.patchValue({ baseSize: `${AGENTICA_BASE}`, ratio: `${AGENTICA_RATIO}` });
    // The button that was pressed is about to disappear.
    focusOn(this.host.querySelector<HTMLElement>('[formcontrolname="baseSize"]'));
  }

  protected async submit(event: Event): Promise<void> {
    event.preventDefault();
    if (this.data.searching()) return;
    // Enter in these fields shows the result in the preview. It must not leave the step.
    const field = document.activeElement?.getAttribute('formcontrolname');
    if (field === 'baseSize' || field === 'ratio') {
      this.checkScale(field);
      return;
    }
    if (this.data.typeface() === GOOGLE && !this.data.googleFont()) {
      await this.loadGoogle();
      if (!this.data.googleFont()) return;
    }
    if (field === 'googleName') return;
    this.continue();
  }
}
