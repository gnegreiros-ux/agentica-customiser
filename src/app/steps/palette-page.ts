import { Component, computed, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import '@agentica-ds/components/agtc-banner';
import '@agentica-ds/components/agtc-button';
import '@agentica-ds/components/agtc-link';
import '@agentica-ds/components/agtc-radio';
import '@agentica-ds/components/agtc-radio-group';
import { Ramp } from '../color/ramp';
import { Combobox, ComboboxOption } from '../color/combobox';
import { capitalized, contrastStatus } from '../color/labels';
import { Family, LIBRARY_FAMILIES, libraryName, SourceId } from '../color/families';
import { agenticaScale, matchRoles, Role, RoleId, ROLES } from '../color/palette';
import { AGENTICA_FORMS } from '../core/agentica-forms';
import { FileField } from '../font/file-field';
import { nameOf } from './customisation';
import { keyShade } from './outcome';
import { focusOn, StepForm, StepLink } from './step-form';

/** Families the three libraries have, to compare them at a glance. */
const SPECTRUM = ['red', 'orange', 'green', 'teal', 'blue', 'indigo', 'pink'];

@Component({
  selector: 'app-palette-page',
  imports: [ReactiveFormsModule, AGENTICA_FORMS, Combobox, FileField, Ramp, StepLink],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  templateUrl: './palette-page.html',
  styleUrls: ['../core/choices.css', './step.css'],
})
export class PalettePage extends StepForm {
  protected readonly step = 'palette';
  protected readonly sources: readonly {
    id: SourceId;
    label: string;
    about: string;
    colors: readonly string[];
  }[] = [
    ...(['radix', 'tailwind', 'material'] as const).map((id) => {
      const families = LIBRARY_FAMILIES.filter(({ source }) => source === id);
      return {
        id,
        label: libraryName(id),
        about: id === 'radix' ? "Agentica's source" : `${families.length} families`,
        colors: SPECTRUM.flatMap((name) => families.filter((family) => family.name === name)).map(
          ({ light }) => keyShade(light),
        ),
      };
    }),
    { id: 'file', label: 'My own color file', about: 'JSON (DTCG) or CSS variables', colors: [] },
  ];
  protected readonly sourceName = computed(() => {
    const source = this.data.source();
    return source === 'file' ? 'your file' : libraryName(source);
  });
  private readonly matched = computed(() => matchRoles(this.data.available()));
  /** Families the source suggests, and whether they are all in use already. */
  protected readonly canMatch = computed(() => {
    const matched = Object.entries(this.matched());
    const { source } = this.data;
    return (
      source() !== 'radix' &&
      matched.some(([role, id]) => this.data.families()[role as RoleId] !== id)
    );
  });
  protected readonly unmatched = computed(() =>
    ROLES.filter(({ id }) => !this.matched()[id]).map(({ label }) => label),
  );

  protected readonly roles = computed(() =>
    ROLES.map((role) => {
      const original = agenticaOption(role);
      const chosen = this.data.selection()[role.id];
      const others = this.data
        .available()
        .filter(({ source, name }) => !(source === 'radix' && name === role.families[0]));
      return {
        ...role,
        options: [original, ...others.map(optionOf)],
        selected: chosen ? optionOf(chosen) : original,
      };
    }),
  );
  protected readonly status = computed(() => {
    const { gaps, checked } = this.data.palette();
    return contrastStatus(gaps.length, checked);
  });
  protected useSource(): void {
    this.data.useFamilies(this.matched());
  }

  protected async pickFile(file: File): Promise<void> {
    await this.data.pickColors(file);
    if (this.data.errors().colorFile) this.focusFirstError();
  }

  protected reset(): void {
    this.data.resetColors();
    // The button that was pressed is about to disappear.
    focusOn(this.host.querySelector<HTMLElement>('app-combobox'));
  }

  protected submit(event: Event): void {
    event.preventDefault();
    this.continue();
  }
}

const optionOf = (family: Family): ComboboxOption => ({
  value: family.id,
  label: capitalized(family.name),
  description: nameOf(family),
  colors: Object.values(family.light),
});

function agenticaOption(role: Role): ComboboxOption {
  const { name, light } = agenticaScale(role);
  return {
    value: '',
    label: capitalized(name),
    description: 'Agentica',
    colors: Object.values(light),
  };
}
