import {
  Component,
  computed,
  CUSTOM_ELEMENTS_SCHEMA,
  effect,
  ElementRef,
  input,
  signal,
  viewChild,
} from '@angular/core';
import '@agentica-ds/components/agtc-banner';
import '@agentica-ds/components/agtc-segmented';
import { detailOf } from '../core/detail';
import { DEFAULT_FAMILY, familyOf, FontChoice } from '../font/font-choice';
import { PreviewEvent, PreviewState, Theme } from './preview-message';

// WHY an iframe: semantic tokens are declared on :root as var(--agtc-primitive-…) and are
// resolved there. Overriding a primitive on a <section> changes nothing below it. A separate
// document has its own :root, and leaves the font of the application itself untouched.
@Component({
  selector: 'app-preview-frame',
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: `
    <div class="toolbar">
      <h2>Aperçu</h2>
      <agtc-segmented
        label="Thème de l'aperçu"
        [options]="themes"
        [value]="theme()"
        (change)="pickTheme($event)"
      ></agtc-segmented>
    </div>
    <p class="status" role="status">{{ status() }}</p>
    @if (failed()) {
      <agtc-banner variant="danger" severity-label="Erreur : " live="polite">
        La police {{ family() }} n'a pas pu être chargée dans l'aperçu. Vérifiez votre connexion, puis
        choisissez-la de nouveau.
      </agtc-banner>
    }
    <iframe
      #frame
      src="apercu"
      title="Aperçu des composants Agentica avec la police choisie"
      [style.height.px]="height()"
    ></iframe>
  `,
  styles: `
    :host { display: grid; gap: var(--agtc-semantic-space-layout-component); align-content: start; }
    .toolbar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--agtc-semantic-space-control-gap); }
    .status { margin: 0; color: var(--agtc-semantic-color-text-secondary); }
    iframe {
      box-sizing: border-box;
      width: 100%;
      border: 1px solid var(--agtc-semantic-color-border-default);
      border-radius: var(--agtc-semantic-radius-card);
      background: var(--agtc-semantic-color-background-page);
    }
  `,
  host: { '(window:message)': 'receive($event)' },
})
export class PreviewFrame {
  readonly font = input.required<FontChoice>();

  protected readonly themes = [
    { value: 'light', label: 'Clair' },
    { value: 'dark', label: 'Sombre' },
  ];
  protected readonly theme = signal<Theme>('light');
  protected readonly height = signal(600);
  protected readonly family = computed(() => familyOf(this.font()));
  protected readonly failed = computed(() => {
    const shown = this.shown();
    return shown?.family === this.family() && !shown.loaded;
  });
  protected readonly status = computed(() =>
    this.family() === DEFAULT_FAMILY
      ? `Police affichée : ${DEFAULT_FAMILY}, la police actuelle d'Agentica.`
      : `Police affichée : ${this.family()}.`,
  );

  private readonly frame = viewChild.required<ElementRef<HTMLIFrameElement>>('frame');
  private readonly ready = signal(false);
  private readonly shown = signal<{ family: string; loaded: boolean } | null>(null);

  constructor() {
    effect(() => {
      if (!this.ready()) return;
      const state: PreviewState = { type: 'preview-state', font: this.font(), theme: this.theme() };
      this.frame().nativeElement.contentWindow?.postMessage(state, location.origin);
    });
  }

  protected pickTheme(event: Event): void {
    this.theme.set(detailOf<{ value: Theme }>(event).value);
  }

  protected receive(event: MessageEvent<PreviewEvent>): void {
    if (event.origin !== location.origin) return;
    if (event.source !== this.frame().nativeElement.contentWindow) return;
    switch (event.data.type) {
      case 'preview-ready':
        this.ready.set(true);
        break;
      case 'preview-height':
        this.height.set(event.data.height);
        break;
      case 'preview-font':
        this.shown.set(event.data);
        break;
    }
  }
}
