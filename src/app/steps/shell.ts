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
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import '@agentica-ds/components/agtc-segmented';
import { filter, map, skip } from 'rxjs';
import { detailOf } from '../core/detail';
import { agenticaScale, ROLES } from '../color/palette';
import { familyOf, FontChoice } from '../font/font-choice';
import { aliasesOf, cssNameOf } from '../names/token-names';
import { PreviewFrame } from '../preview/preview-frame';
import { PreviewStatus } from '../preview/preview-status';
import { PreviewColors, Theme, TokenName, View } from '../preview/preview-message';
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
  protected readonly themes = [
    { value: 'light', label: 'Light' },
    { value: 'dark', label: 'Dark' },
  ];
  protected readonly theme = signal<Theme>('light');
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
  private readonly navigated = this.router.events.pipe(
    filter((event) => event instanceof NavigationEnd),
  );
  private readonly url = toSignal(this.navigated.pipe(map((event) => event.urlAfterRedirects)), {
    initialValue: this.router.url,
  });
  protected readonly step = computed<StepId>(
    () => STEP_LIST.find((step) => this.url().startsWith(`/${step.id}`))?.id ?? 'organization',
  );

  protected readonly view = computed<View>(() => {
    const step = this.step();
    if (step === 'organization') return 'identity';
    return step === 'palette' || step === 'roles' || step === 'names' ? step : 'typography';
  });

  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const injector = inject(Injector);
    effect(() => document.documentElement.setAttribute('data-theme', this.theme()));
    // A new step starts at its title, also for the keyboard and screen readers. Not on arrival.
    this.navigated.pipe(skip(1)).subscribe(() =>
      afterNextRender(
        () => {
          scrollTo({ top: 0, behavior: 'instant' });
          host.querySelector<HTMLElement>('main h1')?.focus({ preventScroll: true });
        },
        { injector },
      ),
    );
  }

  protected pickTheme(event: Event): void {
    this.theme.set(detailOf<{ value: Theme }>(event).value);
  }

  protected reportPreview({ family, loaded }: { family: string; loaded: boolean }): void {
    if (family !== familyOf(this.previewed())) return;
    this.status.failed.set(!loaded);
    this.status.message.set(loaded ? `The preview now uses ${family}.` : '');
  }
}
