import { Component, computed, CUSTOM_ELEMENTS_SCHEMA, inject } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import '@agentica-ds/components/agtc-banner';
import '@agentica-ds/components/agtc-button';
import '@agentica-ds/components/agtc-input';
import '@agentica-ds/components/agtc-link';
import { contrastStatus } from '../color/labels';
import { AGENTICA_FORMS } from '../core/agentica-forms';
import { buildExport, download } from '../export/customisation-file';
import { GuideLink } from '../guide/guide-link';
import { Customisation } from './customisation';
import { FieldError, StepLink } from './step-form';
import { positionOf, STEP_LIST } from './steps';

@Component({
  selector: 'app-review-page',
  imports: [ReactiveFormsModule, AGENTICA_FORMS, FieldError, GuideLink, StepLink],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  templateUrl: './review-page.html',
  styleUrl: './step.css',
})
export class ReviewPage {
  protected readonly data = inject(Customisation);
  private readonly router = inject(Router);

  /** Steps that were left with an error after going back to them. */
  protected readonly toFix = computed(() =>
    STEP_LIST.filter((step) => step.available && !this.data.isValid(step.id)),
  );
  protected readonly toFixLabel = computed(() =>
    this.toFix()
      .map((step) => step.label)
      .join(' and '),
  );
  protected readonly contrast = computed(() => {
    const { gaps, checked } = this.data.palette();
    return contrastStatus(gaps.length, checked);
  });
  protected readonly localFiles = computed(() =>
    [this.data.logos().logo && 'your logo', this.data.choice()?.kind === 'file' && 'your fonts']
      .filter(Boolean)
      .join(' and '),
  );

  protected submit(event: Event): void {
    event.preventDefault();
    const choice = this.data.choice();
    if (this.toFix().length || !choice || !this.data.changes().length) return;
    const file = buildExport({
      choice,
      scale: this.data.scale(),
      prefix: this.data.prefix(),
      structure: this.data.structure(),
      handNames: this.data.handNames(),
      colors: this.data.palette().export,
      components: this.data.components(),
      changes: this.data.changes(),
      iconsLater: this.data.iconsLater(),
      systemName: this.data.systemName(),
      decidedBy: this.data.decidedBy(),
      logos: this.data.logos(),
      fields: this.data.form.getRawValue(),
    });
    download(file);
    this.data.exported.set(file.name);
  }

  protected startOver(): void {
    this.data.startOver();
    void this.router.navigate(['/', STEP_LIST[positionOf('organization')].id]);
  }
}
