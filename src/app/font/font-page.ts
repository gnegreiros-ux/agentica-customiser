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
import '@agentica-ds/components/agtc-segmented';
import { distinctUntilChanged } from 'rxjs';
import { AGENTICA_FORMS } from '../core/agentica-forms';
import { detailOf } from '../core/detail';
import { buildExport, download } from '../export/customisation-file';
import { PreviewFrame } from '../preview/preview-frame';
import { Theme } from '../preview/preview-message';
import { FileField } from './file-field';
import {
  DEFAULT_FAMILY,
  familyFromFileName,
  familyOf,
  FontChoice,
  FontFile,
  fontStack,
  isValidFamily,
  readFontFile,
} from './font-choice';
import { findGoogleFont, SUGGESTED_FAMILIES } from './google-fonts';

type Slot = 'regular' | 'bold';
type TextField = 'family' | 'licence' | 'organisation' | 'systemName' | 'decidedBy';
type Errors = Partial<Record<'google' | Slot | TextField, string>>;

// Values of the typeface list that are not the name of a suggested family.
const DEFAULT = 'default';
const OTHER = 'other';
const FILE = 'file';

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
  protected readonly values = { default: DEFAULT, other: OTHER, file: FILE };
  protected readonly stack = fontStack;
  protected readonly defaultFamily = DEFAULT_FAMILY;

  protected readonly form = new FormGroup({
    typeface: text(DEFAULT),
    otherName: text(),
    family: text(),
    licence: text(),
    rationale: text(),
    organisation: text(),
    systemName: text(),
    decidedBy: text(),
  });
  private readonly fields = toSignal(this.form.valueChanges, { initialValue: this.form.value });

  protected readonly typeface = computed(() => this.fields().typeface ?? DEFAULT);
  protected readonly searching = signal(false);
  /** Name of the last downloaded file, while it matches the form. */
  protected readonly exported = signal('');
  protected readonly errors = signal<Errors>({});
  protected readonly files = signal<Partial<Record<Slot, FontFile>>>({});
  protected readonly themes = [
    { value: 'light', label: 'Light' },
    { value: 'dark', label: 'Dark' },
  ];
  protected readonly theme = signal<Theme>('light');
  protected readonly previewStatus = signal('');
  protected readonly previewFailed = signal(false);

  private readonly googleFont = signal<Extract<FontChoice, { kind: 'google' }> | null>(null);
  private readonly family = computed(() => (this.fields().family ?? '').trim());

  /** null while the choice is incomplete: the preview then keeps the current font. */
  protected readonly choice = computed<FontChoice | null>(() => {
    switch (this.typeface()) {
      case DEFAULT:
        return { kind: 'default' };
      case FILE: {
        const { regular, bold } = this.files();
        const family = this.family();
        if (!regular || !isValidFamily(family)) return null;
        return { kind: 'file', family, regular, bold: bold ?? null };
      }
      default:
        return this.googleFont();
    }
  });
  protected readonly previewed = computed<FontChoice>(() => this.choice() ?? { kind: 'default' });

  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly regularField = viewChild<FileField>('regularField');
  private searchId = 0;
  private readonly readIds: Record<Slot, number> = { regular: 0, bold: 0 };

  constructor() {
    effect(() => document.documentElement.setAttribute('data-theme', this.theme()));
    // Any change makes the last downloaded file out of date.
    effect(() => {
      this.fields();
      this.files();
      this.exported.set('');
    });
    this.form.controls.typeface.valueChanges.subscribe((name) => {
      this.errors.set({});
      this.resetSearch();
      if (![DEFAULT, OTHER, FILE].includes(name)) void this.search(name);
    });
    // The field reports the same value again on Enter and on blur: only a real change counts.
    this.form.controls.otherName.valueChanges
      .pipe(distinctUntilChanged())
      .subscribe(() => this.resetSearch());
    for (const field of ['family', 'licence', 'organisation', 'systemName', 'decidedBy'] as const) {
      this.form.controls[field].valueChanges.subscribe(() => this.clearError(field));
    }
  }

  protected pickTheme(event: Event): void {
    this.theme.set(detailOf<{ value: Theme }>(event).value);
  }

  protected reportPreview({ family, loaded }: { family: string; loaded: boolean }): void {
    if (family !== familyOf(this.previewed())) return;
    this.previewFailed.set(!loaded);
    this.previewStatus.set(loaded ? `The preview now uses ${family}.` : '');
  }

  protected searchOther(): void {
    const name = this.form.controls.otherName.value;
    if (!isValidFamily(name)) {
      this.fail({ google: 'Enter the exact font name, for example Work Sans.' });
      return;
    }
    void this.search(name);
  }

  protected async pickFile(slot: Slot, file: File): Promise<void> {
    const id = ++this.readIds[slot];
    this.clearError(slot);
    const font = await readFontFile(file);
    if (id !== this.readIds[slot]) return;
    this.files.update((files) => ({ ...files, [slot]: font ?? undefined }));
    if (!font) {
      this.setError(slot, `${file.name} is not a readable font. Choose a WOFF2, TTF or OTF file.`);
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
    if (this.searching() || this.typeface() === DEFAULT) return;
    // Enter in the name field looks the font up before anything can be exported.
    if (this.typeface() === OTHER && !this.googleFont()) {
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
    if (this.typeface() === FILE) {
      if (!this.files().regular) errors.regular = this.errors().regular ?? 'Choose the regular font file.';
      if (this.errors().bold) errors.bold = this.errors().bold;
      if (!isValidFamily(this.family())) {
        errors.family = 'Enter a name made of letters, digits, spaces or hyphens.';
      }
      if (!this.form.controls.licence.value.trim()) {
        errors.licence = 'Enter the license that allows you to use this font on the web.';
      }
    } else if (!this.googleFont()) {
      errors.google = this.errors().google ?? 'Choose a font that loads.';
    }
    const { organisation, systemName, decidedBy } = this.form.getRawValue();
    if (!organisation.trim()) errors.organisation = 'Enter the name of your organization.';
    if (!systemName.trim()) errors.systemName = 'Enter the name of your design system.';
    else if (/agentica/i.test(systemName)) {
      errors.systemName = 'Choose a name without “Agentica”, which is a trademark.';
    }
    if (!decidedBy.trim()) errors.decidedBy = 'Enter the name or role of the person who decides.';
    return errors;
  }

  private async search(name: string): Promise<void> {
    const id = ++this.searchId;
    this.clearError('google');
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
      'google',
      result.reason === 'network'
        ? 'Google Fonts is not responding. Check your connection, then try again.'
        : `Google Fonts has no “${name.trim()}”. Check the spelling and the capitals.`,
    );
  }

  private resetSearch(): void {
    this.searchId++;
    this.searching.set(false);
    this.googleFont.set(null);
    this.clearError('google');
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
