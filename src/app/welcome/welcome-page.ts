import { Component, computed, CUSTOM_ELEMENTS_SCHEMA, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import '@agentica-ds/components/agtc-code-block';
import '@agentica-ds/components/agtc-link';
import '@agentica-ds/components/agtc-radio';
import '@agentica-ds/components/agtc-radio-group';
import { buildPalette } from '../color/palette';
import { Ramp } from '../color/ramp';
import { detailOf } from '../core/detail';
import { Header } from '../core/header';
import { AppTheme } from '../core/theme';
import { FontChoice } from '../font/font-choice';
import { GuideLink } from '../guide/guide-link';
import { previewColors } from '../preview/preview-colors';
import { PreviewFrame } from '../preview/preview-frame';
import { Customisation } from '../steps/customisation';
import { keyColors, outcomes } from '../steps/outcome';
import { STEP_LIST, stepAt } from '../steps/steps';
import { Example, EXAMPLES, fontOf } from './examples';

/** First page: what the app does, shown on made-up organizations, then what comes out of it. */
@Component({
  selector: 'app-welcome-page',
  imports: [GuideLink, Header, PreviewFrame, Ramp, RouterLink],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  templateUrl: './welcome-page.html',
  styleUrls: ['../core/choices.css', './welcome-page.css'],
})
export class WelcomePage {
  private readonly data = inject(Customisation);
  protected readonly theme = inject(AppTheme).value;

  protected readonly examples = EXAMPLES.map((example) => ({
    ...example,
    colors: keyColors(example.selection),
  }));
  protected readonly example = signal<Example>(EXAMPLES[0]);
  protected readonly font = signal<FontChoice>({ kind: 'default' });
  private readonly palette = computed(() => buildPalette(this.example().selection));
  protected readonly colors = computed(() =>
    previewColors(this.palette(), this.example().selection, this.theme()),
  );
  protected readonly identity = computed(() => {
    const { name, prefix } = this.example();
    return { name, prefix, logo: null };
  });

  protected readonly steps = computed(() => {
    const { name, selection, prefix, decisions } = this.example();
    const results = outcomes({
      name,
      font: this.font(),
      selection,
      palette: this.palette(),
      prefix,
      decisions,
    });
    return STEP_LIST.map((step) => ({ ...step, result: results[step.id] }));
  });

  /** The first lines of the exported file, as customisation/markdown.mjs writes them. */
  protected readonly excerpt = computed(() => {
    const name = this.example().decisions ? this.example().name : 'Your organization';
    return `# Customize Agentica for ${name}

This file is for an AI agent. It turns a local copy of the
Agentica design system into **${name} Design System**.
It holds everything: the instructions, the choices, and a
script that applies them.`;
  });

  /** Someone who comes back finds their work, not the beginning. */
  protected readonly draft = computed(() => {
    const reached = this.data.reached();
    return reached ? { name: this.data.organisation(), step: stepAt(reached) } : null;
  });

  protected async pick(event: Event, stage: HTMLElement): Promise<void> {
    const { value } = detailOf<{ value: string }>(event);
    const example = EXAMPLES.find(({ id }) => id === value)!;
    const font = await fontOf(example);
    // The name, the colors and the font change together.
    if ((event.target as HTMLElement & { value: string }).value !== value) return;
    this.example.set(example);
    this.font.set(font);
    // On a phone, the result is below the choice.
    const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (stage.offsetWidth >= document.documentElement.clientWidth) {
      stage.scrollIntoView({ block: 'nearest', behavior: smooth ? 'smooth' : 'instant' });
    }
  }
}
