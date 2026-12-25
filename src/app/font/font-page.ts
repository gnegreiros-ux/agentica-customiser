import {
  afterNextRender,
  Component,
  computed,
  CUSTOM_ELEMENTS_SCHEMA,
  effect,
  ElementRef,
  inject,
  Injector,
  linkedSignal,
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
  isValidFamily,
  readFontFile,
} from './font-choice';
import {
  AGENTICA_BASE,
  AGENTICA_RATIO,
  BASE_LIMITS,
  isAgenticaScale,
  parseBase,
  parseRatio,
  RATIO_LIMITS,
  typeScale,
} from '../scale/type-scale';
import { findGoogleFont } from './google-fonts';

type Slot = 'regular' | 'bold';
type ScaleField = 'baseSize' | 'ratio';
type TextField = 'family' | 'licence' | 'organisation' | 'systemName' | 'decidedBy';
type Errors = Partial<Record<'google' | Slot | ScaleField | TextField, string>>;

const DEFAULT = 'default';
const GOOGLE = 'google';
const FILE = 'file';

const SCALE_ERRORS: Record<ScaleField, string> = {
  baseSize: `Enter a whole number from ${BASE_LIMITS.min} to ${BASE_LIMITS.max}.`,
  ratio: `Enter a number from ${RATIO_LIMITS.min} to ${RATIO_LIMITS.max}, for example 1.25.`,
};

const text = (value = '') => new FormControl(value, { nonNullable: true });

@Component({
  selector: 'app-font-page',
  imports: [ReactiveFormsModule, AGENTICA_FORMS, FileField, PreviewFrame],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  templateUrl: './font-page.html',
  styleUrl: './font-page.css',
})
export class FontPage {
  protected readonly values = { default: DEFAULT, google: GOOGLE, file: FILE };
  protected readonly defaultFamily = DEFAULT_FAMILY;

  protected readonly form = new FormGroup({
    typeface: text(DEFAULT),
    googleName: text(),
    family: text(),
    licence: text(),
    baseSize: text(`${AGENTICA_BASE}`),
    ratio: text(`${AGENTICA_RATIO}`),
    rationale: text(),
    scaleRationale: text(),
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

  // While a number is incomplete or out of range, the preview keeps the last valid one.
  private readonly baseSize = linkedSignal<number | null, number>({
    source: () => parseBase(this.fields().baseSize ?? ''),
    computation: (typed, previous) => typed ?? previous?.value ?? AGENTICA_BASE,
  });
  private readonly ratio = linkedSignal<number | null, number>({
    source: () => parseRatio(this.fields().ratio ?? ''),
    computation: (typed, previous) => typed ?? previous?.value ?? AGENTICA_RATIO,
  });
  protected readonly scale = computed(() => typeScale(this.baseSize(), this.ratio()));
  protected readonly newScale = computed(() => !isAgenticaScale(this.scale()));
  protected readonly newFont = computed(() => this.typeface() !== DEFAULT);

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
    this.form.controls.typeface.valueChanges.subscribe(() => {
      this.errors.set({});
      this.resetSearch();
    });
    // The field reports the same value again on Enter and on blur: only a real change counts.
    this.form.controls.googleName.valueChanges
      .pipe(distinctUntilChanged())
      .subscribe(() => this.resetSearch());
    for (const field of ['family', 'licence', 'baseSize', 'ratio', 'organisation', 'systemName', 'decidedBy'] as const) {
      this.form.controls[field].valueChanges
        .pipe(distinctUntilChanged())
        .subscribe(() => this.clearError(field));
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

  protected searchGoogle(): void {
    const name = this.form.controls.googleName.value;
    if (!isValidFamily(name)) {
      this.fail({ google: 'Enter a font name, for example Work Sans.' });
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

  protected checkScale(field: ScaleField): void {
    const { [field]: error } = this.scaleErrors();
    if (error) this.setError(field, error);
  }

  protected resetScale(): void {
    this.form.patchValue({ baseSize: `${AGENTICA_BASE}`, ratio: `${AGENTICA_RATIO}` });
    // The button that was pressed is about to disappear.
    this.focusField(this.host.querySelector('[formcontrolname="baseSize"]'));
  }

  protected submit(event: Event): void {
    event.preventDefault();
    // Enter in a number of the scale applies it, and must not complain about the export.
    const field = document.activeElement?.getAttribute('formcontrolname');
    if (field === 'baseSize' || field === 'ratio') {
      this.checkScale(field);
      return;
    }
    if (this.searching()) return;
    // Enter in the name field looks the font up before anything can be exported.
    if (this.typeface() === GOOGLE && !this.googleFont()) {
      this.searchGoogle();
      return;
    }
    const errors = this.validate();
    const choice = this.choice();
    if (Object.keys(errors).length || !choice) {
      this.fail(errors);
      return;
    }
    if (!this.newFont() && !this.newScale()) return;
    const file = buildExport(choice, this.scale(), this.form.getRawValue());
    download(file);
    this.exported.set(file.name);
  }

  private scaleErrors(): Pick<Errors, ScaleField> {
    const { baseSize, ratio } = this.form.getRawValue();
    return {
      ...(parseBase(baseSize) === null && { baseSize: SCALE_ERRORS.baseSize }),
      ...(parseRatio(ratio) === null && { ratio: SCALE_ERRORS.ratio }),
    };
  }

  private validate(): Errors {
    const errors: Errors = this.scaleErrors();
    if (this.typeface() === FILE) {
      if (!this.files().regular) errors.regular = this.errors().regular ?? 'Choose the regular font file.';
      if (this.errors().bold) errors.bold = this.errors().bold;
      if (!isValidFamily(this.family())) {
        errors.family = 'Enter a name made of letters, digits, spaces or hyphens.';
      }
      if (!this.form.controls.licence.value.trim()) {
        errors.licence = 'Enter the license that allows you to use this font on the web.';
      }
    } else if (this.typeface() === GOOGLE && !this.googleFont()) {
      errors.google = this.errors().google ?? 'Load a Google font first.';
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
        : `Google Fonts has no “${name.trim()}”. Check the spelling.`,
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

  /** Agentica's text field and checkbox do not delegate focus to their inner input. */
  private focusField(field: HTMLElement | null): void {
    (field?.shadowRoot?.querySelector('input') ?? field?.querySelector<HTMLElement>('[tabindex="0"]') ?? field)?.focus();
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
        this.focusField(this.host.querySelector('[data-invalid="true"]'));
      },
      { injector: this.injector },
    );
  }
}
