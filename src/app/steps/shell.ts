import { Component, computed, CUSTOM_ELEMENTS_SCHEMA, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import '@agentica-ds/components/agtc-segmented';
import { filter, map } from 'rxjs';
import { AppTheme } from '../core/theme';
import { agenticaScale, ROLES } from '../color/palette';
import { familyOf, FontChoice } from '../font/font-choice';
import { aliasesOf, cssNameOf } from '../names/token-names';
import { PreviewFrame } from '../preview/preview-frame';
import { PreviewStatus } from '../preview/preview-status';
import { PreviewColors, TokenName, View } from '../preview/preview-message';
import { Customisation } from './customisation';
import { STEP_LIST, StepId } from './steps';
import { Stepper } from './stepper';

/** Semantic and component tokens, to show what a naming order changes. */
const SAMPLES = [
  'semantic.color.background.page',
  'semantic.color.text.secondary',
  'semantic.typography.body.size',
  'semantic.space.layout.section',
  'component.button.primary.background-hover',
  'component.input.default.border-focus',
  'component.card.default.radius',
];

@Component({
  selector: 'app-shell',
  imports: [PreviewFrame, RouterLink, RouterOutlet, Stepper],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  templateUrl: './shell.html',
  styleUrl: './shell.css',
})
export class Shell {
  protected readonly data = inject(Customisation);
  protected readonly status = inject(PreviewStatus);
  protected readonly appTheme = inject(AppTheme);
  protected readonly theme = this.appTheme.value;
  protected readonly previewed = computed<FontChoice>(
    () => this.data.choice() ?? { kind: 'default' },
  );
  protected readonly identity = computed(() => {
    const { logo, logoDark } = this.data.logos();
    return {
      name: this.data.organisation(),
      logo: ((this.theme() === 'dark' && logoDark) || logo)?.dataUrl ?? null,
      prefix: this.data.prefix(),
    };
  });

  protected readonly colors = computed<PreviewColors>(() => {
    const { values, changed } = this.data.palette();
    const theme = this.theme();
    return {
      semantic: Object.fromEntries(changed.map((name) => [name, values[theme][name]])),
      components: this.data.components(),
      ramps: ROLES.map((role) => {
        const family = this.data.selection()[role.id] ?? agenticaScale(role);
        const scale = (theme === 'dark' && family.dark) || family.light;
        return { role: role.label, family: family.name, shades: Object.values(scale) };
      }),
    };
  });

  protected readonly names = computed<readonly TokenName[]>(() => {
    const structure = this.data.structure();
    const aliases = structure && aliasesOf(structure);
    return [
      ...this.data
        .handNames()
        .map(({ name, token }) => ({ original: cssNameOf(token), second: name })),
      ...SAMPLES.map((id) => ({ original: cssNameOf(id), second: aliases?.get(id) ?? null })),
    ];
  });

  private readonly router = inject(Router);
  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );
  protected readonly step = computed<StepId>(
    () => STEP_LIST.find((step) => this.url().startsWith(`/${step.id}`))?.id ?? 'organization',
  );

  protected readonly view = computed<View>(() => {
    const step = this.step();
    if (step === 'organization') return 'identity';
    return step === 'palette' || step === 'roles' || step === 'names' ? step : 'typography';
  });

  /** Safari ignores scroll-padding when the keyboard moves to a field: it stays under the sticky preview. */
  protected uncover(event: FocusEvent, stage: HTMLElement): void {
    const field = event.target as HTMLElement;
    // A click must not move the page. The field itself can be inside a component.
    if (!(event.composedPath()[0] as HTMLElement).matches(':focus-visible')) return;
    const { top, left } = field.getBoundingClientRect();
    const cover = stage.getBoundingClientRect();
    if (top < cover.bottom && left >= cover.left) field.scrollIntoView({ block: 'nearest' });
  }

  protected reportPreview({ family, loaded }: { family: string; loaded: boolean }): void {
    if (family !== familyOf(this.previewed())) return;
    this.status.failed.set(!loaded);
    this.status.message.set(loaded ? `The preview now uses ${family}.` : '');
  }
}
