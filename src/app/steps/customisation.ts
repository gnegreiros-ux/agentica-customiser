import { computed, effect, inject, Injectable, linkedSignal, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup } from '@angular/forms';
import { distinctUntilChanged, skip, startWith } from 'rxjs';
import {
  DEFAULT_FAMILY,
  familyFromFileName,
  familyOf,
  FontChoice,
  FontFile,
  isValidFamily,
  readFontFile,
} from '../font/font-choice';
import { pathProblem } from '../core/local-file';
import { Logos, readLogo } from '../core/logo';
import { Mode } from '../color/contrast';
import { readable } from '../color/labels';
import { Family, LIBRARY_FAMILIES, libraryName, SourceId } from '../color/families';
import { importColors, ImportedColors } from '../color/import-colors';
import {
  buildPalette,
  COMPONENT_COLORS,
  matchRoles,
  RoleId,
  ROLES,
  Selection,
  Shades,
} from '../color/palette';
import { findGoogleFont } from '../font/google-fonts';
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
import { HandName, isStructure, nameProblem, NAMES_OF, Structure } from '../names/token-names';
import { DraftStorage } from './draft-storage';
import { lastPosition, positionOf, StepId } from './steps';

export const DEFAULT = 'default';
export const GOOGLE = 'google';
export const FILE = 'file';
/** Agentica's icon library, and the answer of someone who has not chosen yet. */
export const LUCIDE = 'lucide';
export const UNDECIDED = 'undecided';
export const NO_STRUCTURE = 'none';
export const AGENTICA_PREFIX = 'agtc';

export type Slot = 'regular' | 'bold';
export type ScaleField = 'baseSize' | 'ratio';
type TextField =
  | 'family'
  | 'licence'
  | 'regularPath'
  | 'boldPath'
  | 'organisation'
  | 'logoPath'
  | 'logoDarkPath'
  | 'prefix'
  | 'leadName'
  | 'leadTitle';
export type Errors = Partial<
  Record<
    | 'googleName'
    | 'logo'
    | 'logoDark'
    | 'colorFile'
    | 'handName'
    | 'handToken'
    | Slot
    | ScaleField
    | TextField,
    string
  >
>;
export type GoogleFont = Extract<FontChoice, { kind: 'google' }>;

export interface Change {
  readonly topic: 'naming' | 'fonts' | 'typeScale' | 'colors' | 'components';
  readonly title: string;
  readonly summary: string;
  readonly step: StepId;
  /** Form field that holds the reason. */
  readonly reason:
    'namingRationale' | 'rationale' | 'scaleRationale' | 'colorRationale' | 'componentRationale';
}

/** Families the organization brings, with what the import left out. */
export interface OwnColors extends ImportedColors {
  readonly fileName: string;
}

export type Families = Readonly<Partial<Record<RoleId, string>>>;

/** Where a family comes from. */
export const nameOf = ({ source, file }: Family): string =>
  source === 'file' ? file!.name : libraryName(source);

const TRADEMARK = /agentica/i;

const text = (value = '') => new FormControl(value, { nonNullable: true });

/** Everything the person decides, shared by the steps and kept in this browser as a draft. */
@Injectable({ providedIn: 'root' })
export class Customisation {
  readonly form = new FormGroup({
    organisation: text(),
    logoPath: text(),
    logoDarkPath: text(),
    prefix: text(AGENTICA_PREFIX),
    leadName: text(),
    leadTitle: text(),
    typeface: text(DEFAULT),
    googleName: text(),
    family: text(),
    licence: text(),
    regularPath: text(),
    boldPath: text(),
    baseSize: text(`${AGENTICA_BASE}`),
    ratio: text(`${AGENTICA_RATIO}`),
    icons: text(LUCIDE),
    paletteSource: text('radix'),
    structure: text(NO_STRUCTURE),
    handName: text(),
    namingRationale: text(),
    rationale: text(),
    scaleRationale: text(),
    colorRationale: text(),
    componentRationale: text(),
  });
  readonly fields = toSignal(this.form.valueChanges, { initialValue: this.form.value });
  readonly errors = signal<Errors>({});
  /** `logoDark` replaces `logo` in the dark theme. */
  readonly logos = signal<Logos>({});
  readonly files = signal<Partial<Record<Slot, FontFile>>>({});
  readonly googleFont = signal<GoogleFont | null>(null);
  readonly ownColors = signal<OwnColors | null>(null);
  /** Id of the family chosen for a role. A role left out keeps Agentica's. */
  readonly families = signal<Families>({});
  /** Shades set by hand at the Color roles step. */
  readonly shades = signal<Shades>({});
  /** Component colors pointed at another role: "button.primary.text" to "color.text.primary". */
  readonly components = signal<Readonly<Record<string, string>>>({});
  /** Second names written one by one at the Token names step. */
  readonly handNames = signal<readonly HandName[]>([]);
  /** Token chosen for the name being written. */
  readonly handToken = signal('');
  readonly searching = signal(false);
  /** Furthest step reached so far: this one and those before it can be opened. */
  readonly reached = signal(0);
  /** Name of the last downloaded file, while it matches the choices. */
  readonly exported = signal('');

  readonly typeface = computed(() => this.fields().typeface ?? DEFAULT);
  readonly organisation = computed(() => (this.fields().organisation ?? '').trim());
  readonly systemName = computed(() => `${this.organisation()} Design System`);
  /** Whoever is responsible for the design system decides: each decision record names them. */
  readonly decidedBy = computed(() =>
    [this.fields().leadName, this.fields().leadTitle].map((part) => (part ?? '').trim()).join(', '),
  );
  private readonly family = computed(() => (this.fields().family ?? '').trim());

  /** null while the choice is incomplete. */
  readonly choice = computed<FontChoice | null>(() => {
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

  // While a value is incomplete or out of range, the preview keeps the last valid one.
  readonly prefix = this.lastValid(() => parsePrefix(this.fields().prefix ?? ''), AGENTICA_PREFIX);
  private readonly baseSize = this.lastValid(
    () => parseBase(this.fields().baseSize ?? ''),
    AGENTICA_BASE,
  );
  private readonly ratio = this.lastValid(
    () => parseRatio(this.fields().ratio ?? ''),
    AGENTICA_RATIO,
  );
  readonly scale = computed(() => typeScale(this.baseSize(), this.ratio()));
  readonly newScale = computed(() => !isAgenticaScale(this.scale()));

  /** Order of the second names, or null. */
  readonly structure = computed<Structure | null>(() => {
    const value = this.fields().structure ?? '';
    return isStructure(value) ? value : null;
  });

  /** Either way Lucide stays in place: a later choice is made with the agent. */
  readonly iconsLater = computed(() => this.fields().icons === UNDECIDED);

  readonly source = computed(() => (this.fields().paletteSource ?? 'radix') as SourceId);
  /** Families of the source being looked at. */
  readonly available = computed<readonly Family[]>(() =>
    this.source() === 'file'
      ? (this.ownColors()?.families ?? [])
      : LIBRARY_FAMILIES.filter(({ source }) => source === this.source()),
  );
  readonly selection = computed<Selection>(() => {
    const all = [...LIBRARY_FAMILIES, ...(this.ownColors()?.families ?? [])];
    return Object.fromEntries(
      Object.entries(this.families()).flatMap(([role, id]) => {
        const family = all.find((candidate) => candidate.id === id);
        return family ? [[role, family]] : [];
      }),
    );
  });
  readonly palette = computed(() => buildPalette(this.selection(), this.shades()));
  /** Agentica's ADR-114 only accepts Radix. */
  readonly outsideRadix = computed(() =>
    Object.values(this.selection()).some(({ source }) => source !== 'radix'),
  );

  /** What differs from Agentica: the review lists it and the exported file records it. */
  readonly changes = computed<readonly Change[]>(() => {
    const changes: Change[] = [];
    const structure = this.structure();
    const hand = this.handNames();
    if (this.prefix() !== AGENTICA_PREFIX) {
      changes.push({
        topic: 'naming',
        title: 'Token names',
        summary: [
          `Prefix ${this.prefix()} replaces ${AGENTICA_PREFIX}`,
          structure ? `Second names in the “${NAMES_OF[structure]}” order` : '',
          hand.length ? `Names added by hand: ${hand.map(({ name }) => name).join(', ')}` : '',
        ]
          .filter(Boolean)
          .join('. '),
        step: 'names',
        reason: 'namingRationale',
      });
    }
    const choice = this.choice();
    if (choice && choice.kind !== 'default') {
      changes.push({
        topic: 'fonts',
        title: 'Typeface',
        summary: `${familyOf(choice)} replaces ${DEFAULT_FAMILY}`,
        step: 'typography',
        reason: 'rationale',
      });
    }
    if (this.newScale()) {
      const { base, ratio } = this.scale();
      changes.push({
        topic: 'typeScale',
        title: 'Type scale',
        summary: `Base ${base} px and ratio ${ratio} replace ${AGENTICA_BASE} px and ${AGENTICA_RATIO}`,
        step: 'typography',
        reason: 'scaleRationale',
      });
    }
    if (this.palette().changed.length) {
      const selection = this.selection();
      const { custom } = this.palette();
      const chosen = ROLES.flatMap(({ id, label }) => {
        const family = selection[id];
        return family ? [`${label.toLowerCase()} ${family.name} (${nameOf(family)})`] : [];
      });
      changes.push({
        topic: 'colors',
        title: 'Colors',
        summary: [
          chosen.length ? `New families: ${chosen.join(', ')}` : '',
          custom.length
            ? `Shades set by hand: ${custom.map((name) => readable(name).toLowerCase()).join(', ')}`
            : '',
        ]
          .filter(Boolean)
          .join('. '),
        step: chosen.length ? 'palette' : 'roles',
        reason: 'colorRationale',
      });
    }
    const exceptions = Object.entries(this.components());
    if (exceptions.length) {
      changes.push({
        topic: 'components',
        title: 'Component colors',
        summary: exceptions
          .map(([token, name]) => `${token} uses ${name.replace('color.', '')}`)
          .join(', '),
        step: 'roles',
        reason: 'componentRationale',
      });
    }
    return changes;
  });

  private readonly storage = inject(DraftStorage);
  private searchId = 0;
  private colorId = 0;
  private readonly logoIds: Record<keyof Logos, number> = { logo: 0, logoDark: 0 };
  private readonly readIds: Record<Slot, number> = { regular: 0, bold: 0 };

  constructor() {
    this.restore();
    effect(() =>
      this.storage.save({
        fields: this.fields() as Record<string, string>,
        logos: this.logos(),
        googleFont: this.googleFont(),
        ownColors: this.ownColors(),
        families: this.families(),
        shades: this.shades(),
        components: this.components(),
        handNames: this.handNames(),
        reached: this.reached(),
      }),
    );
    // Any change makes the last downloaded file out of date.
    effect(() => {
      this.fields();
      this.logos();
      this.files();
      this.googleFont();
      this.palette();
      this.components();
      this.handNames();
      this.exported.set('');
    });

    // Fields report the same value again on Enter and on blur: only a real change counts.
    const { typeface, googleName, ...others } = this.form.controls;
    for (const control of [typeface, googleName]) {
      control.valueChanges
        .pipe(startWith(control.value), distinctUntilChanged(), skip(1))
        .subscribe(() => {
          if (control === typeface) this.errors.set({});
          this.resetSearch();
        });
    }
    for (const [name, control] of Object.entries(others)) {
      control.valueChanges
        .pipe(distinctUntilChanged())
        .subscribe(() =>
          this.clearError(name === 'paletteSource' ? 'colorFile' : (name as keyof Errors)),
        );
    }
  }

  /** Errors of one step, with the values as they are now. */
  validate(step: StepId): Errors {
    if (step === 'organization') return this.organizationErrors();
    if (step === 'typography') return { ...this.typefaceErrors(), ...this.scaleErrors() };
    if (step === 'names') return this.nameErrors();
    return {};
  }

  /** Same as `validate`, recomputed when a value changes. */
  isValid(step: StepId): boolean {
    this.fields();
    this.logos();
    this.files();
    this.googleFont();
    this.handNames();
    return !Object.keys(this.validate(step)).length;
  }

  complete(step: StepId): void {
    this.reached.update((reached) =>
      Math.max(reached, Math.min(positionOf(step) + 1, lastPosition)),
    );
  }

  scaleErrors(): Pick<Errors, ScaleField> {
    const { baseSize, ratio } = this.form.getRawValue();
    return {
      ...(parseBase(baseSize) === null && {
        baseSize: `Enter a whole number from ${BASE_LIMITS.min} to ${BASE_LIMITS.max}.`,
      }),
      ...(parseRatio(ratio) === null && {
        ratio: `Enter a number from ${RATIO_LIMITS.min} to ${RATIO_LIMITS.max}, for example 1.25.`,
      }),
    };
  }

  /** Looks for the typed name on Google Fonts. The result is in `googleFont` or in `errors`. */
  async searchGoogle(): Promise<void> {
    const name = this.form.controls.googleName.value;
    if (!isValidFamily(name)) {
      this.setError('googleName', 'Enter a font name, for example Work Sans.');
      return;
    }
    const id = ++this.searchId;
    this.clearError('googleName');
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
      'googleName',
      result.reason === 'network'
        ? 'Google Fonts is not responding. Check your connection, then try again.'
        : `Google Fonts has no “${name.trim()}”. Check the spelling.`,
    );
  }

  async pickFile(slot: Slot, file: File): Promise<void> {
    const id = ++this.readIds[slot];
    this.clearError(slot);
    const font = await readFontFile(file);
    if (id !== this.readIds[slot]) return;
    this.files.update((files) => ({ ...files, [slot]: font ?? undefined }));
    this.clearError(`${slot}Path`);
    if (!font) {
      this.setError(slot, `${file.name} is not a readable font. Choose a WOFF2, TTF or OTF file.`);
      return;
    }
    if (slot === 'regular' && !this.family()) {
      this.form.controls.family.setValue(familyFromFileName(file.name));
    }
  }

  removeBold(): void {
    this.readIds.bold++;
    this.files.update(({ regular }) => ({ regular }));
    this.clearError('bold');
    this.form.controls.boldPath.reset();
  }

  async pickLogo(slot: keyof Logos, file: File): Promise<void> {
    const id = ++this.logoIds[slot];
    this.clearError(slot);
    const logo = await readLogo(file);
    if (id !== this.logoIds[slot]) return;
    // The previous logo, if any, stays in use.
    if ('reason' in logo) this.setError(slot, logo.reason);
    else {
      this.logos.update((logos) => ({ ...logos, [slot]: logo }));
      this.clearError(`${slot}Path`);
    }
  }

  /** The dark version goes with the logo: it can't be used alone. */
  removeLogo(slot: keyof Logos): void {
    for (const removed of slot === 'logo' ? (['logo', 'logoDark'] as const) : [slot]) {
      this.logoIds[removed]++;
      this.logos.update(({ [removed]: _, ...others }) => others);
      this.clearError(removed);
      this.form.controls[`${removed}Path`].reset();
    }
  }

  /** Reads a color file, then gives its families to the roles they are named after. */
  async pickColors(file: File): Promise<void> {
    const id = ++this.colorId;
    this.clearError('colorFile');
    const result = await importColors(file);
    if (id !== this.colorId) return;
    if (!result.ok) {
      // The previous file, if any, stays in use.
      this.setError('colorFile', result.reason);
      return;
    }
    const { families, ignored } = result;
    this.ownColors.set({ fileName: file.name, families, ignored });
    // A family of the previous file may not exist in this one.
    const kept = Object.entries(this.families()).filter(
      ([, family]) => !family.startsWith('file:'),
    );
    this.families.set({ ...Object.fromEntries(kept), ...matchRoles(families) });
  }

  pickFamily(role: RoleId, family: string): void {
    this.families.update(({ [role]: _, ...others }) =>
      family ? { ...others, [role]: family } : others,
    );
  }

  useFamilies(families: Families): void {
    this.families.update((current) => ({ ...current, ...families }));
  }

  /** Agentica's families and shades. Component colors keep pointing at the roles they were given. */
  resetColors(): void {
    this.families.set({});
    this.shades.set({});
  }

  pickShade(name: string, mode: Mode, reference: string): void {
    this.shades.update((shades) => ({ ...shades, [name]: { ...shades[name], [mode]: reference } }));
  }

  resetShade(name: string): void {
    this.shades.update(({ [name]: _, ...others }) => others);
  }

  pickComponent(token: string, name: string): void {
    this.components.update(({ [token]: _, ...others }) =>
      name === COMPONENT_COLORS[token] ? others : { ...others, [token]: name },
    );
  }

  resetRoles(): void {
    this.shades.set({});
    this.components.set({});
  }

  pickHandToken(token: string): void {
    this.handToken.set(token);
    this.clearError('handToken');
  }

  /** False when the name or the token is not usable: the reason is in `errors`. */
  addHandName(): boolean {
    const { handName } = this.form.controls;
    const name = handName.value.trim();
    const token = this.handToken();
    const problem = nameProblem(name, this.structure(), this.handNames());
    if (problem) this.setError('handName', problem);
    if (!token) this.setError('handToken', 'Choose the token this name stands for.');
    if (problem || !token) return false;
    this.handNames.update((names) => [...names, { name, token }]);
    this.handToken.set('');
    handName.reset();
    return true;
  }

  removeHandName(name: string): void {
    this.handNames.update((names) => names.filter((other) => other.name !== name));
    this.clearError('handName');
  }

  /** Back to Agentica's values, with nothing left in this browser. */
  startOver(): void {
    this.form.reset();
    this.resetSearch();
    this.readIds.regular++;
    this.readIds.bold++;
    this.colorId++;
    this.logoIds.logo++;
    this.logoIds.logoDark++;
    this.logos.set({});
    this.files.set({});
    this.ownColors.set(null);
    this.resetColors();
    this.resetRoles();
    this.handNames.set([]);
    this.handToken.set('');
    this.errors.set({});
    this.reached.set(0);
  }

  setError(field: keyof Errors, message: string): void {
    this.errors.update((errors) => ({ ...errors, [field]: message }));
  }

  private clearError(field: keyof Errors): void {
    this.errors.update(({ [field]: _, ...rest }) => rest);
  }

  private nameErrors(): Errors {
    const { prefix, handName } = this.form.getRawValue();
    const errors: Errors = {};
    const prefixError = prefixProblem(prefix);
    if (prefixError) errors.prefix = prefixError;
    else if (prefix.trim() === AGENTICA_PREFIX && (this.structure() || this.handNames().length)) {
      errors.prefix = 'Choose your own prefix to use second names.';
    }
    // The order can be changed after a name was added, and give the same name to another token.
    const clash = this.handNames().find(({ name }, index, names) =>
      nameProblem(
        name,
        this.structure(),
        names.filter((_, other) => other !== index),
      ),
    );
    if (clash) errors.handName = `“${clash.name}” is already the name of a token. Remove it above.`;
    else if (handName.trim()) errors.handName = 'Add this name, or clear the field.';
    return errors;
  }

  private organizationErrors(): Errors {
    const { organisation, logoPath, logoDarkPath, prefix, leadName, leadTitle } =
      this.form.getRawValue();
    const errors: Errors = {};
    if (!organisation.trim()) errors.organisation = 'Enter the name of your organization.';
    else if (TRADEMARK.test(organisation)) {
      errors.organisation = 'Enter a name without “Agentica”, which is a trademark.';
    }
    const { logo, logoDark } = this.logos();
    const logoError = logo && pathProblem(logoPath, logo.name);
    if (logoError) errors.logoPath = logoError;
    const darkError = logoDark && pathProblem(logoDarkPath, logoDark.name);
    if (darkError) errors.logoDarkPath = darkError;
    const prefixError = prefixProblem(prefix);
    if (prefixError) errors.prefix = prefixError;
    if (!leadName.trim()) errors.leadName = 'Enter the name of the person responsible.';
    if (!leadTitle.trim()) errors.leadTitle = 'Enter the title of this person.';
    return errors;
  }

  private typefaceErrors(): Errors {
    const errors: Errors = {};
    if (this.typeface() === FILE) {
      const { regular, bold } = this.files();
      const { regularPath, boldPath } = this.form.getRawValue();
      if (!regular) errors.regular = this.errors().regular ?? 'Choose the regular font file.';
      const regularError = regular && pathProblem(regularPath, regular.name);
      if (regularError) errors.regularPath = regularError;
      if (this.errors().bold) errors.bold = this.errors().bold;
      const boldError = bold && pathProblem(boldPath, bold.name);
      if (boldError) errors.boldPath = boldError;
      if (!isValidFamily(this.family())) {
        errors.family = 'Enter a name made of letters, digits, spaces or hyphens.';
      }
      if (!this.form.controls.licence.value.trim()) {
        errors.licence = 'Enter the license that allows you to use this font on the web.';
      }
    } else if (this.typeface() === GOOGLE && !this.googleFont()) {
      errors.googleName = this.errors().googleName ?? 'Load a Google font first.';
    }
    return errors;
  }

  private resetSearch(): void {
    this.searchId++;
    this.searching.set(false);
    this.googleFont.set(null);
    this.clearError('googleName');
  }

  private restore(): void {
    const draft = this.storage.load();
    if (!draft) return;
    this.form.patchValue(draft.fields);
    this.logos.set(draft.logos);
    this.googleFont.set(draft.googleFont);
    this.ownColors.set(draft.ownColors);
    this.families.set(draft.families);
    this.shades.set(draft.shades);
    this.components.set(draft.components);
    this.handNames.set(draft.handNames);
    this.reached.set(Math.min(draft.reached, lastPosition));
  }

  private lastValid<T>(source: () => T | null, fallback: T) {
    return linkedSignal<T | null, T>({
      source,
      computation: (typed, previous) => typed ?? previous?.value ?? fallback,
    });
  }
}

function parsePrefix(typed: string): string | null {
  const prefix = typed.trim();
  return /^[a-z][a-z0-9]{1,11}$/.test(prefix) && !TRADEMARK.test(prefix) ? prefix : null;
}

function prefixProblem(typed: string): string {
  if (parsePrefix(typed) !== null) return '';
  return TRADEMARK.test(typed)
    ? 'Choose a prefix without “agentica”, which is a trademark.'
    : 'Use 2 to 12 lowercase letters or digits, starting with a letter.';
}
