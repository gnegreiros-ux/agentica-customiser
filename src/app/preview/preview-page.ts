import {
  afterNextRender,
  Component,
  computed,
  CUSTOM_ELEMENTS_SCHEMA,
  ElementRef,
  signal,
  viewChild,
} from '@angular/core';
import '@agentica-ds/components/agtc-badge';
import '@agentica-ds/components/agtc-banner';
import '@agentica-ds/components/agtc-button';
import '@agentica-ds/components/agtc-card';
import '@agentica-ds/components/agtc-checkbox';
import '@agentica-ds/components/agtc-code-block';
import '@agentica-ds/components/agtc-input';
import '@agentica-ds/components/agtc-link';
import '@agentica-ds/components/agtc-radio';
import '@agentica-ds/components/agtc-radio-group';
import '@agentica-ds/components/agtc-segmented';
import '@agentica-ds/components/agtc-table';
import '@agentica-ds/components/agtc-tabs';
import '@agentica-ds/components/agtc-toggle';
import '@agentica-ds/components/agtc-top-nav';
import { familyOf, FontChoice, fontStack, WEIGHTS, weightsOf } from '../font/font-choice';
import { AGENTICA_SIZES, Sizes, Step, STEPS, toRem } from '../scale/type-scale';
import {
  Identity,
  PreviewColors,
  PreviewEvent,
  PreviewState,
  RoleRamp,
  TokenName,
  View,
} from './preview-message';

/** Agentica has a second font for marketing pages. A chosen font replaces both, as in the export. */
const FONT_TOKENS = ['--agtc-primitive-fontFamily-base', '--agtc-primitive-fontFamily-marketing'];
const SEMANTIC = '--agtc-semantic-';
const COMPONENT = '--agtc-component-';
const cssName = (prefix: string, token: string): string => prefix + token.replaceAll('.', '-');
const SIZE_TOKEN = '--agtc-primitive-fontSize-';
// Own name for picked files, so that a font installed on the computer can never replace them.
const FILE_ALIAS = 'agentica-preview';

const WEIGHT_NAMES: Record<number, string> = {
  400: 'Regular',
  500: 'Medium',
  700: 'Bold',
  800: 'Extrabold',
};

/** What Agentica uses each size for, with words of a length that suits it. `token` is semantic. */
const ROLES: Record<Step, { name: string; token: string; sample: string }> = {
  '9xl': {
    name: 'Marketing page title',
    token: 'marketing-typography-hero',
    sample: 'Borrow',
  },
  '6xl': { name: 'Marketing headline', token: 'marketing-typography-display', sample: 'Mend it' },
  '5xl': { name: 'Hero', token: 'typography-hero', sample: "Fix it, don't bin it" },
  '4xl': { name: 'Heading 1', token: 'typography-heading-1', sample: 'Repair night' },
  '3xl': { name: 'Heading 2', token: 'typography-heading-2', sample: 'Bring a broken lamp' },
  '2xl': { name: 'Heading 3', token: 'typography-heading-3', sample: 'Meet the volunteers' },
  xl: { name: 'Heading 4', token: 'typography-heading-4', sample: 'What you can bring' },
  lg: { name: 'Heading 5', token: 'typography-heading-5', sample: 'Toasters, lamps and jackets' },
  base: {
    name: 'Body',
    token: 'typography-body',
    sample:
      'Volunteers show you how to mend it, and you take it home working. Tools and tea are on us.',
  },
  sm: { name: 'Label', token: 'typography-label', sample: 'Email address' },
  xs: {
    name: 'Detail',
    token: 'typography-detail',
    sample: 'Doors close at 9 p.m. Children are welcome with an adult.',
  },
};

@Component({
  selector: 'app-preview-page',
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  templateUrl: './preview-page.html',
  styleUrl: './preview-page.css',
  host: { '(window:message)': 'receive($event)' },
})
export class PreviewPage {
  protected readonly shown = signal<FontChoice>({ kind: 'default' });
  protected readonly view = signal<View>('identity');
  protected readonly identity = signal<Identity>({ name: '', logo: null, prefix: 'agtc' });
  protected readonly ramps = signal<readonly RoleRamp[]>([]);
  protected readonly names = signal<readonly TokenName[]>([]);
  /** A few names, to show what the prefix changes. */
  protected readonly tokens = computed(() =>
    ['color-action-primary', 'color-text-primary', 'space-layout-section'].map(
      (name) => `--${this.identity().prefix}-semantic-${name}`,
    ),
  );
  /** Letters of the longest word: a name is sized so that no word is cut. */
  protected readonly longestWord = computed(() =>
    Math.max(
      ...(this.identity().name || 'Your organization').split(/[\s-]+/).map((word) => word.length),
    ),
  );
  protected readonly family = computed(() => familyOf(this.shown()));
  protected readonly weights = computed(() =>
    weightsOf(this.shown()).map((value) => ({ value, name: WEIGHT_NAMES[value] })),
  );
  /** What the browser does for the weights Agentica uses and the font lacks. */
  protected readonly gap = computed(() => {
    const provided = weightsOf(this.shown());
    if (!provided.includes(700))
      return 'No bold in this font. The browser fakes it for headings and buttons.';
    const missing = WEIGHTS.filter((weight) => !provided.includes(weight));
    if (!missing.length) return '';
    return `No ${missing.join(' or ')} in this font. The browser uses the closest weight.`;
  });
  protected readonly nav = [
    { label: 'Tools', href: '#tools' },
    { label: 'Opening hours', href: '#hours' },
    { label: 'Join', href: '#join', cta: true },
  ];
  protected readonly tabs = [
    { value: 'tools', label: 'Power tools' },
    { value: 'garden', label: 'Garden' },
  ];
  protected readonly days = ['Today', 'This week', 'Later'];
  protected readonly columns = ['Tool', 'Shelf', 'Due'];
  protected readonly rows = [
    ['Cordless drill', 'A4', 'Friday'],
    ['Belt sander', 'A7', 'Sunday'],
    ['Heat gun', 'B2', 'Monday'],
  ];
  protected readonly confusable = ['Il1', 'O0o', 'bdpq', 'rnm', 'S5', 'B8'];

  private colorTokens: readonly string[] = [];
  private readonly sizes = signal<Sizes>(AGENTICA_SIZES);
  /** Largest first, as on a page. */
  protected readonly ladder = computed(() =>
    [...STEPS].reverse().map((step) => {
      const size = this.sizes()[step];
      const { name, token, sample } = ROLES[step];
      return {
        step,
        name,
        sample,
        size,
        was: size === AGENTICA_SIZES[step] ? null : AGENTICA_SIZES[step],
        family: token.startsWith('marketing')
          ? 'var(--agtc-semantic-marketing-typography-family)'
          : null,
        fontSize: `var(--agtc-semantic-${token}-size)`,
        weight: `var(--agtc-semantic-${token}-weight)`,
        lineHeight: `var(--agtc-semantic-${token}-line-height)`,
      };
    }),
  );

  private readonly scale = viewChild<ElementRef<HTMLElement>>('scale');
  private readonly specimen = viewChild<ElementRef<HTMLElement>>('specimen');
  private readonly root = document.documentElement;
  private readonly files = new Set<FontFace>();
  private stylesheet: HTMLLinkElement | null = null;
  private current: FontChoice | null = null;

  constructor() {
    afterNextRender(() => this.send({ type: 'preview-ready' }));
  }

  protected receive(event: MessageEvent<PreviewState>): void {
    if (event.origin !== location.origin || event.source !== parent) return;
    if (event.data.type !== 'preview-state') return;
    this.root.setAttribute('data-theme', event.data.theme);
    this.identity.set(event.data.identity);
    this.names.set(event.data.names);
    if (event.data.view !== this.view()) {
      this.view.set(event.data.view);
      scrollTo({ top: 0, behavior: 'instant' });
    }
    this.showColors(event.data.colors);
    this.showSizes(event.data.sizes);
    if (!this.sameFont(event.data.font)) void this.showFont(event.data.font);
  }

  private showColors({ semantic, components, ramps }: PreviewColors): void {
    this.colorTokens.forEach((token) => this.root.style.removeProperty(token));
    const values = [
      ...Object.entries(semantic).map(([name, value]) => [cssName(SEMANTIC, name), value]),
      ...Object.entries(components).map(([name, value]) => [
        cssName(COMPONENT, name),
        value === 'transparent' ? value : `var(${cssName(SEMANTIC, value)})`,
      ]),
    ];
    this.colorTokens = values.map(([token, value]) => {
      this.root.style.setProperty(token, value);
      return token;
    });
    this.ramps.set(ramps);
  }

  private showSizes(sizes: Sizes): void {
    if (STEPS.every((step) => sizes[step] === this.sizes()[step])) return;
    for (const step of STEPS) this.root.style.setProperty(SIZE_TOKEN + step, toRem(sizes[step]));
    this.sizes.set(sizes);
    // The change is far below the specimen: bring it into view.
    const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    const top = this.scale()?.nativeElement.offsetTop;
    if (top) scrollTo({ top, behavior: smooth ? 'smooth' : 'instant' });
  }

  /** Each message is a copy: without this, a new size would load the font and replay its entrance. */
  private sameFont(font: FontChoice): boolean {
    const { current } = this;
    if (current?.kind !== font.kind) return false;
    if (font.kind === 'google')
      return current.kind === 'google' && current.stylesheet === font.stylesheet;
    return font.kind === 'default';
  }

  private async showFont(font: FontChoice): Promise<void> {
    this.current = font;
    let loaded = true;
    if (font.kind === 'google') loaded = await this.loadGoogle(font);
    if (font.kind === 'file') loaded = await this.loadFiles(font);
    if (this.current !== font) return; // another font was picked meanwhile

    if (!loaded) {
      // Forget a failed font, so that choosing it again tries again.
      this.current = null;
      this.stylesheet?.remove();
      this.stylesheet = null;
    }

    const previous = this.family();
    if (font.kind === 'default' || !loaded) {
      for (const token of FONT_TOKENS) this.root.style.removeProperty(token);
      this.shown.set({ kind: 'default' });
    } else {
      const stack = fontStack(font.kind === 'google' ? font.family : FILE_ALIAS);
      for (const token of FONT_TOKENS) this.root.style.setProperty(token, stack);
      this.shown.set(font);
    }
    if (this.family() !== previous) this.playSpecimen();
    this.send({ type: 'preview-font', family: familyOf(font), loaded });
  }

  /** The letters rise into place: the change is seen where it happens. */
  private playSpecimen(): void {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    scrollTo({ top: 0, behavior: 'smooth' });
    this.specimen()?.nativeElement.animate(
      [
        { transform: 'translateY(35%)', opacity: 0 },
        { transform: 'none', opacity: 1 },
      ],
      { duration: 450, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' },
    );
  }

  private async loadGoogle(font: Extract<FontChoice, { kind: 'google' }>): Promise<boolean> {
    if (this.stylesheet?.href !== font.stylesheet) {
      this.stylesheet?.remove();
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = font.stylesheet;
      this.stylesheet = link;
      const settled = new Promise<boolean>((resolve) => {
        link.onload = () => resolve(true);
        link.onerror = () => resolve(false);
      });
      document.head.append(link);
      if (!(await settled)) return false;
    }
    try {
      const faces = await Promise.all(
        font.weights.map((weight) => document.fonts.load(`${weight} 1em '${font.family}'`)),
      );
      return faces.every((list) => list.length > 0);
    } catch {
      return false;
    }
  }

  private async loadFiles(font: Extract<FontChoice, { kind: 'file' }>): Promise<boolean> {
    const { regular, bold } = font;
    const faces = [
      new FontFace(FILE_ALIAS, regular.data, {
        weight: regular.variable ? (bold ? '100 699' : '100 900') : '400',
      }),
    ];
    if (bold) faces.push(new FontFace(FILE_ALIAS, bold.data, { weight: '700' }));
    try {
      await Promise.all(faces.map((face) => face.load()));
    } catch {
      return false;
    }
    if (this.current !== font) return false;
    this.files.forEach((face) => document.fonts.delete(face));
    this.files.clear();
    for (const face of faces) {
      document.fonts.add(face);
      this.files.add(face);
    }
    return true;
  }

  private send(message: PreviewEvent): void {
    if (parent !== window) parent.postMessage(message, location.origin);
  }
}
