import { Component, computed, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import '@agentica-ds/components/agtc-banner';
import '@agentica-ds/components/agtc-button';
import '@agentica-ds/components/agtc-link';
import '@agentica-ds/components/agtc-radio';
import '@agentica-ds/components/agtc-radio-group';
import { Combobox, ComboboxOption } from '../color/combobox';
import { Family, libraryName, SourceId } from '../color/families';
import { agenticaScale, matchRoles, Role, RoleId, ROLES } from '../color/palette';
import { AGENTICA_FORMS } from '../core/agentica-forms';
import { FileField } from '../font/file-field';
import { nameOf } from './customisation';
import { focusOn, StepForm, StepLink } from './step-form';

@Component({
  selector: 'app-palette-page',
  imports: [ReactiveFormsModule, AGENTICA_FORMS, Combobox, FileField, StepLink],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  templateUrl: './palette-page.html',
  styleUrl: './step.css',
})
export class PalettePage extends StepForm {
  protected readonly step = 'palette';
  protected readonly sources: readonly { id: SourceId; label: string }[] = [
    { id: 'radix', label: libraryName('radix') },
    { id: 'tailwind', label: libraryName('tailwind') },
    { id: 'material', label: libraryName('material') },
    { id: 'file', label: 'My own color file' },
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
    return gaps.length
      ? `${gaps.length} of ${checked} color pairs are below WCAG AA, in light and dark modes.`
      : `All ${checked} color pairs meet WCAG AA, in light and dark modes.`;
  });
  protected readonly gaps = computed(() =>
    this.data.palette().gaps.map(({ mode, foreground, background, ratio, minimum }) => ({
      id: `${mode} ${foreground} ${background}`,
      text: `${readable(foreground)} on ${readable(background)}, ${mode}`,
      ratio: `${(Math.floor(ratio * 100) / 100).toFixed(2)}:1, needs ${minimum}:1`,
    })),
  );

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

const capitalized = (text: string): string =>
  text[0].toUpperCase() + text.slice(1).replaceAll('-', ' ');
/** "color.text.secondary" to "Text secondary". */
const readable = (token: string): string =>
  capitalized(token.replace('color.', '').replaceAll('.', ' '));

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
