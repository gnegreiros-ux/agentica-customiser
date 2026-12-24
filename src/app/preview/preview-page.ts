import { afterNextRender, Component, CUSTOM_ELEMENTS_SCHEMA, DestroyRef, ElementRef, inject } from '@angular/core';
import '@agentica-ds/components/agtc-badge';
import '@agentica-ds/components/agtc-banner';
import '@agentica-ds/components/agtc-button';
import '@agentica-ds/components/agtc-card';
import '@agentica-ds/components/agtc-checkbox';
import '@agentica-ds/components/agtc-input';
import { FontChoice, fontStack } from '../font/font-choice';
import { PreviewEvent, PreviewState } from './preview-message';

const FONT_TOKEN = '--agtc-primitive-fontFamily-base';
// Own name for picked files, so that a font installed on the computer can never replace them.
const FILE_ALIAS = 'agentica-apercu';

@Component({
  selector: 'app-preview-page',
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: `
    <main>
      <section aria-labelledby="textes">
        <h1 id="textes">Titre de niveau 1</h1>
        <h2>Titre de niveau 2</h2>
        <h3>Titre de niveau 3</h3>
        <p>
          Voix ambiguë d'un cœur qui, au zéphyr, préfère les jattes de kiwis. Ce paragraphe montre la
          taille de lecture courante, avec les accents et ligatures du français.
        </p>
        <p class="detail">Texte de détail, utilisé pour l'aide et les légendes.</p>
      </section>

      <agtc-card>
        <h3 slot="header">Caractères faciles à confondre</h3>
        <p class="glyphs">
          @for (group of confusable; track group) {
            <span>{{ group }}</span>
          }
        </p>
        <p class="detail">Chaque caractère doit rester reconnaissable, surtout en basse vision.</p>
      </agtc-card>

      <section class="stack" aria-label="Composants">
        <agtc-input label="Courriel" helper-text="Exemple : nom@organisation.ca" type="email"></agtc-input>
        <agtc-checkbox label="Recevoir les mises à jour" checked></agtc-checkbox>
        <div class="row">
          <agtc-button>Enregistrer</agtc-button>
          <agtc-button variant="secondary">Annuler</agtc-button>
          <agtc-badge variant="success">Approuvé</agtc-badge>
          <agtc-badge variant="warning">À revoir</agtc-badge>
        </div>
        <agtc-banner variant="info" heading="Message d'information" severity-label="Information : ">
          Les composants héritent de la police définie à la racine.
        </agtc-banner>
      </section>
    </main>
  `,
  styles: `
    main { display: grid; gap: var(--agtc-semantic-space-layout-component); padding: var(--agtc-semantic-space-layout-component); }
    .stack { display: grid; gap: var(--agtc-semantic-space-layout-component); }
    .row { display: flex; flex-wrap: wrap; align-items: center; gap: var(--agtc-semantic-space-control-gap); }
    .glyphs { display: flex; flex-wrap: wrap; column-gap: var(--agtc-semantic-space-layout-component); font-size: var(--agtc-semantic-typography-heading-3-size); line-height: var(--agtc-semantic-typography-heading-3-line-height); }
  `,
  host: { '(window:message)': 'receive($event)' },
})
export class PreviewPage {
  protected readonly confusable = ['I l 1', 'O 0 o', 'b d p q', 'rn m', 'S 5', 'B 8'];

  private readonly root = document.documentElement;
  private readonly files = new Set<FontFace>();
  private stylesheet: HTMLLinkElement | null = null;
  private current: FontChoice | null = null;

  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const main = host.querySelector('main')!;
      const observer = new ResizeObserver(() =>
        this.send({ type: 'preview-height', height: Math.ceil(main.getBoundingClientRect().height) + 2 }),
      );
      observer.observe(main);
      destroyRef.onDestroy(() => observer.disconnect());
      this.send({ type: 'preview-ready' });
    });
  }

  protected receive(event: MessageEvent<PreviewState>): void {
    if (event.origin !== location.origin || event.source !== parent) return;
    if (event.data.type !== 'preview-state') return;
    this.root.setAttribute('data-theme', event.data.theme);
    void this.showFont(event.data.font);
  }

  private async showFont(font: FontChoice): Promise<void> {
    this.current = font;
    if (font.kind === 'default') {
      this.root.style.removeProperty(FONT_TOKEN);
      return;
    }
    const cssFamily = font.kind === 'google' ? font.family : FILE_ALIAS;
    const loaded = await (font.kind === 'google' ? this.loadGoogle(font) : this.loadFiles(font));
    if (this.current !== font) return; // another font was picked meanwhile
    if (loaded) this.root.style.setProperty(FONT_TOKEN, fontStack(cssFamily));
    else this.root.style.removeProperty(FONT_TOKEN);
    this.send({ type: 'preview-font', family: font.family, loaded });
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
