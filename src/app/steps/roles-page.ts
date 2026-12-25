import { Component, computed, CUSTOM_ELEMENTS_SCHEMA, signal } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import '@agentica-ds/components/agtc-button';
import '@agentica-ds/components/agtc-link';
import '@agentica-ds/components/agtc-toggle';
import { Combobox, ComboboxOption } from '../color/combobox';
import { Mode, MODES } from '../color/contrast';
import { capitalized, contrastStatus, pairText, ratioText, readable } from '../color/labels';
import { ADJUSTABLE_NAMES, Check, COMPONENT_COLORS, Gap, Shade } from '../color/palette';
import { Ramp } from '../color/ramp';
import { AGENTICA_FORMS } from '../core/agentica-forms';
import { detailOf } from '../core/detail';
import { focusOn, StepForm, StepLink } from './step-form';

const GROUPS: readonly { readonly title: string; readonly prefixes: readonly string[] }[] = [
  { title: 'Action', prefixes: ['action', 'control'] },
  { title: 'Text and icons', prefixes: ['text', 'icon'] },
  { title: 'Background', prefixes: ['background'] },
  { title: 'Border', prefixes: ['border'] },
  { title: 'Message', prefixes: ['feedback'] },
  { title: 'Brand and illustration', prefixes: ['brand', 'illustration', 'viz'] },
];

const COMPONENTS = [...new Set(Object.keys(COMPONENT_COLORS).map((token) => token.split('.')[0]))];

@Component({
  selector: 'app-roles-page',
  imports: [ReactiveFormsModule, AGENTICA_FORMS, Combobox, Ramp, StepLink],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  templateUrl: './roles-page.html',
  styleUrls: ['./step.css', './roles-page.css'],
})
export class RolesPage extends StepForm {
  protected readonly step = 'roles';
  protected readonly modes = MODES;
  /** The only color being adjusted. */
  protected readonly opened = signal('');
  protected readonly byComponent = signal(Object.keys(this.data.components()).length > 0);
  protected readonly component = signal(COMPONENTS[0]);

  protected readonly status = computed(() => {
    const { gaps, checked } = this.data.palette();
    return contrastStatus(gaps.length, checked);
  });
  protected readonly gaps = computed(() => {
    const palette = this.data.palette();
    return palette.gaps.map((gap) => {
      const fix = palette.fixFor(gap);
      return {
        gap,
        id: `${gap.mode} ${gap.foreground} ${gap.background}`,
        text: `${pairText(gap)}, ${gap.mode}`,
        ratio: `${ratioText(gap.ratio)}, needs ${gap.minimum}:1`,
        fix: fix && {
          ...fix,
          label: `Use ${fix.shade.label} for ${readable(fix.name).toLowerCase()}`,
        },
      };
    });
  });

  protected readonly groups = computed(() => {
    const palette = this.data.palette();
    return GROUPS.map(({ title, prefixes }) => ({
      title,
      rows: ADJUSTABLE_NAMES.filter((name) => prefixes.includes(name.split('.')[1])).map((name) => {
        const [light, dark] = MODES.map((mode) => palette.shadeOf(name, mode));
        const checks = MODES.map((mode) => palette.checksOf(name, mode));
        const failing = MODES.filter((_, index) => checks[index].some(({ passes }) => !passes));
        const verdict = !checks[0].length
          ? ''
          : failing.length
            ? `Below AA in ${failing.join(' and ')}.`
            : 'Passes AA.';
        return {
          name,
          id: name.replaceAll('.', '-'),
          label: readable(name),
          detail: `Light ${light.label}, dark ${dark.label}. ${verdict}`,
          colors: [light.value, dark.value],
          custom: palette.custom.includes(name),
        };
      }),
    }));
  });

  /** The two fields of the open color, with what each shade would give. */
  protected readonly editor = computed(() => {
    const name = this.opened();
    if (!name) return null;
    const palette = this.data.palette();
    return {
      name,
      fields: MODES.map((mode) => {
        const option = (shade: Shade): ComboboxOption => ({
          value: shade.reference,
          label: shade.label,
          description: [shade.value, verdictOf(palette.checksOf(name, mode, shade.reference))]
            .filter(Boolean)
            .join(', '),
          colors: [shade.value],
        });
        return {
          mode,
          label: `${readable(name)}, ${mode}`,
          options: palette.shadesFor(name, mode).map(option),
          selected: option(palette.shadeOf(name, mode)),
          checks: palette
            .checksOf(name, mode)
            .map(
              (check) =>
                `${pairText(check)}: ${ratioText(check.ratio)}${check.passes ? '' : `, needs ${check.minimum}:1`}`,
            ),
        };
      }),
    };
  });

  protected readonly componentOptions: readonly ComboboxOption[] = COMPONENTS.map((name) => ({
    value: name,
    label: capitalized(name),
    description: `${Object.keys(COMPONENT_COLORS).filter((token) => token.startsWith(`${name}.`)).length} colors`,
    colors: [],
  }));
  protected readonly selectedComponent = computed(() =>
    this.componentOptions.find(({ value }) => value === this.component())!,
  );
  private readonly semanticOptions = computed<readonly ComboboxOption[]>(() => {
    const palette = this.data.palette();
    return [
      { value: 'transparent', label: 'Transparent', description: '', colors: [] },
      ...ADJUSTABLE_NAMES.map((name) => ({
        value: name,
        label: readable(name),
        description: '',
        colors: MODES.map((mode) => palette.shadeOf(name, mode).value),
      })),
    ];
  });
  protected readonly componentRows = computed(() => {
    const options = this.semanticOptions();
    return Object.entries(COMPONENT_COLORS)
      .filter(([token]) => token.startsWith(`${this.component()}.`))
      .map(([token, original]) => {
        const current = this.data.components()[token] ?? original;
        return {
          token,
          label: capitalized(
            token
              .split('.')
              .slice(1)
              .filter((part) => part !== 'default')
              .join(' '),
          ),
          hint:
            current === original
              ? 'As in Agentica.'
              : `Agentica uses ${readable(original).toLowerCase()}.`,
          options,
          selected: options.find(({ value }) => value === current)!,
        };
      });
  });
  protected readonly changed = computed(
    () => this.data.palette().custom.length + Object.keys(this.data.components()).length,
  );

  protected toggle(name: string): void {
    this.opened.update((opened) => (opened === name ? '' : name));
  }

  protected pickShade(name: string, mode: Mode, reference: string): void {
    this.data.pickShade(name, mode, reference);
  }

  protected fix({ name, shade }: { name: string; shade: Shade }, { mode }: Gap): void {
    this.data.pickShade(name, mode, shade.reference);
    // The button that was pressed is about to disappear.
    focusOn(this.host.querySelector<HTMLElement>('#contrast'));
  }

  protected resetShade(name: string): void {
    this.data.resetShade(name);
    focusOn(this.host.querySelector<HTMLElement>(`#${name.replaceAll('.', '-')}`));
  }

  protected showComponents(event: Event): void {
    this.byComponent.set(detailOf<{ checked: boolean }>(event).checked);
  }

  protected resetAll(): void {
    this.data.resetRoles();
    focusOn(this.host.querySelector<HTMLElement>('#contrast'));
  }

  protected submit(event: Event): void {
    event.preventDefault();
    this.continue();
  }
}

/** The weakest pair of a color, compared with what it needs. */
function verdictOf(checks: readonly Check[]): string {
  if (!checks.length) return '';
  const worst = checks.reduce((a, b) => (b.ratio / b.minimum < a.ratio / a.minimum ? b : a));
  return `${ratioText(worst.ratio)} ${worst.passes ? 'passes' : `needs ${worst.minimum}:1`}`;
}
