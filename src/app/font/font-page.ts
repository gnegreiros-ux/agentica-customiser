import {
  afterNextRender,
  Component,
  computed,
  CUSTOM_ELEMENTS_SCHEMA,
  effect,
  ElementRef,
  inject,
  Injector,
  signal,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import '@agentica-ds/components/agtc-banner';
import '@agentica-ds/components/agtc-button';
import '@agentica-ds/components/agtc-input';
import '@agentica-ds/components/agtc-link';
import '@agentica-ds/components/agtc-radio';
import '@agentica-ds/components/agtc-radio-group';
import { distinctUntilChanged } from 'rxjs';
import { AGENTICA_FORMS } from '../core/agentica-forms';
import { buildExport, download } from '../export/customisation-file';
import { PreviewFrame } from '../preview/preview-frame';
import { Theme } from '../preview/preview-message';
import { FileField } from './file-field';
import {
  DEFAULT_FAMILY,
  familyFromFileName,
  FontChoice,
  FontFile,
  hasBold,
  isValidFamily,
  readFontFile,
} from './font-choice';
import { findGoogleFont, SUGGESTED_FAMILIES } from './google-fonts';

type Source = 'default' | 'google' | 'file';
type Slot = 'regular' | 'bold';
type TextField = 'family' | 'licence' | 'organisation' | 'systemName' | 'decidedBy';
type Errors = Partial<Record<'google' | 'other' | Slot | TextField, string>>;

const OTHER = 'other';

const text = (value = '') => new FormControl(value, { nonNullable: true });

@Component({
  selector: 'app-font-page',
  imports: [ReactiveFormsModule, AGENTICA_FORMS, FileField, PreviewFrame],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  templateUrl: './font-page.html',
  styleUrl: './font-page.css',
})
export class FontPage {
  protected readonly suggested = SUGGESTED_FAMILIES;
  protected readonly other = OTHER;
  protected readonly defaultFamily = DEFAULT_FAMILY;

  protected readonly form = new FormGroup({
    source: new FormControl<Source>('default', { nonNullable: true }),
    google: text(),
    otherName: text(),
    family: text(),
    licence: text(),
    rationale: text(),
    organisation: text(),
    systemName: text(),
    decidedBy: text(),
  });
  private readonly values = toSignal(this.form.valueChanges, { initialValue: this.form.value });

  protected readonly source = computed(() => this.values().source ?? 'default');
  protected readonly wantsOther = computed(() => this.values().google === OTHER);
  protected readonly searching = signal(false);
  /** Name of the last downloaded file, while it matches the form. */
  protected readonly exported = signal('');
  protected readonly errors = signal<Errors>({});
  protected readonly files = signal<Partial<Record<Slot, FontFile>>>({});
  protected readonly appTheme = signal<Theme>('light');

  private readonly googleFont = signal<Extract<FontChoice, { kind: 'google' }> | null>(null);
  private readonly family = computed(() => (this.values().family ?? '').trim());

  /** null while the choice is incomplete: the preview then keeps the current font. */
  protected readonly choice = computed<FontChoice | null>(() => {
    switch (this.source()) {
      case 'default':
        return { kind: 'default' };
      case 'google':
        return this.googleFont();
      case 'file': {
        const { regular, bold } = this.files();
        const family = this.family();
        if (!regular || !isValidFamily(family)) return null;
        return { kind: 'file', family, regular, bold: bold ?? null };
      }
    }
  });
  protected readonly previewed = computed<FontChoice>(() => this.choice() ?? { kind: 'default' });
  protected readonly replaces = computed(() => this.previewed().kind !== 'default');
  protected readonly lacksBold = computed(() => !hasBold(this.previewed()));

  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly regularField = viewChild<FileField>('regularField');
  private searchId = 0;
  private readonly readIds: Record<Slot, number> = { regular: 0, bold: 0 };

  constructor() {
    effect(() => document.documentElement.setAttribute('data-theme', this.appTheme()));
    // Any change makes the last downloaded file out of date.
    effect(() => {
      this.values();
      this.files();
      this.exported.set('');
    });
    this.form.controls.source.valueChanges.subscribe(() => this.errors.set({}));
    this.form.controls.google.valueChanges.subscribe((name) => {
      this.resetSearch();
      if (name && name !== OTHER) void this.search(name, 'google');
    });
    // The field reports the same value again on Enter and on blur: only a real change counts.
    this.form.controls.otherName.valueChanges
      .pipe(distinctUntilChanged())
      .subscribe(() => this.resetSearch());
    for (const field of ['family', 'licence', 'organisation', 'systemName', 'decidedBy'] as const) {
      this.form.controls[field].valueChanges.subscribe(() => this.clearError(field));
    }
  }

  protected toggleAppTheme(): void {
    this.appTheme.update((theme) => (theme === 'dark' ? 'light' : 'dark'));
  }

  protected searchOther(): void {
    const name = this.form.controls.otherName.value;
    if (!isValidFamily(name)) {
      this.fail({ other: 'Entrez le nom exact de la police, par exemple Work Sans.' });
      return;
    }
    void this.search(name, 'other');
  }

  protected async pickFile(slot: Slot, file: File): Promise<void> {
    const id = ++this.readIds[slot];
    this.clearError(slot);
    const font = await readFontFile(file);
    if (id !== this.readIds[slot]) return;
    this.files.update((files) => ({ ...files, [slot]: font ?? undefined }));
    if (!font) {
      this.setError(slot, `${file.name} n'est pas une police lisible. Choisissez un fichier WOFF2, TTF ou OTF.`);
      return;
    }
    if (slot === 'regular' && !this.family()) {
      this.form.controls.family.setValue(familyFromFileName(file.name));
    }
  }

  protected removeBold(): void {
    this.readIds.bold++;
    this.files.update(({ regular }) => ({ regular }));
    this.clearError('bold');
  }

  protected submit(event: Event): void {
    event.preventDefault();
    if (this.searching() || this.source() === 'default') return;
    // Enter in the name field looks the font up before anything can be exported.
    if (this.source() === 'google' && this.wantsOther() && !this.googleFont()) {
      this.searchOther();
      return;
    }
    const errors = this.validate();
    const choice = this.choice();
    if (Object.keys(errors).length || !choice || choice.kind === 'default') {
      this.fail(errors);
      return;
    }
    const file = buildExport(choice, this.form.getRawValue());
    download(file);
    this.exported.set(file.name);
  }

  private validate(): Errors {
    const errors: Errors = {};
    if (this.source() === 'google' && !this.googleFont()) {
      errors.google = this.errors().google ?? 'Choisissez une police dans la liste.';
    }
    if (this.source() === 'file') {
      if (!this.files().regular) errors.regular = this.errors().regular ?? 'Choisissez le fichier de la police normale.';
      if (this.errors().bold) errors.bold = this.errors().bold;
      if (!isValidFamily(this.family())) {
        errors.family = 'Entrez un nom composé de lettres, de chiffres, d’espaces ou de tirets.';
      }
      if (!this.form.controls.licence.value.trim()) {
        errors.licence = 'Indiquez la licence qui vous autorise à utiliser cette police sur le Web.';
      }
    }
    const { organisation, systemName, decidedBy } = this.form.getRawValue();
    if (!organisation.trim()) errors.organisation = 'Entrez le nom de votre organisation.';
    if (!systemName.trim()) errors.systemName = 'Entrez le nom de votre système de design.';
    else if (/agentica/i.test(systemName)) {
      errors.systemName = 'Choisissez un nom sans « Agentica », qui est une marque réservée.';
    }
    if (!decidedBy.trim()) errors.decidedBy = 'Entrez le nom ou le rôle de la personne qui décide.';
    return errors;
  }

  private async search(name: string, field: 'google' | 'other'): Promise<void> {
    const id = ++this.searchId;
    this.clearError(field);
    this.googleFont.set(null);
    this.searching.set(true);
    const result = await findGoogleFont(name);
    if (id !== this.searchId) return;
    this.searching.set(false);
    if (result.ok) {
      this.googleFont.set(result.choice);
      return;
    }
    this.setError(
      field,
      result.reason === 'network'
        ? 'Google Fonts ne répond pas. Vérifiez votre connexion, puis réessayez.'
        : `Google Fonts ne connaît pas « ${name.trim()} ». Vérifiez l'orthographe et les majuscules.`,
    );
  }

  private resetSearch(): void {
    this.searchId++;
    this.searching.set(false);
    this.googleFont.set(null);
    this.clearError('google');
    this.clearError('other');
  }

  private setError(field: keyof Errors, message: string): void {
    this.errors.update((errors) => ({ ...errors, [field]: message }));
  }

  private clearError(field: keyof Errors): void {
    this.errors.update(({ [field]: _, ...rest }) => rest);
  }

  /** Shows the errors and moves the focus to the first field in error. */
  private fail(errors: Errors): void {
    this.errors.set(errors);
    afterNextRender(
      () => {
        if (errors.regular) {
          this.regularField()?.focus();
          return;
        }
        const field = this.host.querySelector<HTMLElement>('[data-invalid="true"]');
        // Agentica's text field and checkbox do not delegate focus to their inner input.
        (field?.shadowRoot?.querySelector('input') ?? field?.querySelector<HTMLElement>('[tabindex="0"]') ?? field)?.focus();
      },
      { injector: this.injector },
    );
  }
}
