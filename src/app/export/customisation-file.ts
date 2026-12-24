import tokensPackage from '@agentica-ds/tokens/package.json';
import componentsPackage from '@agentica-ds/components/package.json';
import { DEFAULT_FAMILY, FontChoice, FontFile, fontStack, hasBold } from '../font/font-choice';

// PROVISIONAL FORMAT. The final schema is being defined separately; everything that knows the
// shape of the exported file is in this module, so that only this module has to change.
export const FORMAT_VERSION = '0.1.0';
export const FILE_NAME = 'agentica-customisation.json';

const fileEntry = (file: FontFile, weight: string) => ({
  name: file.name,
  weight,
  format: file.format,
  variable: file.variable,
  sizeInBytes: file.size,
  sha256: file.sha256,
});

function sourceOf(choice: Exclude<FontChoice, { kind: 'default' }>) {
  if (choice.kind === 'google') {
    return {
      kind: 'google-fonts',
      family: choice.family,
      weights: choice.weights,
      stylesheet: choice.stylesheet,
    };
  }
  return {
    kind: 'file',
    family: choice.family,
    licenceConfirmed: true,
    files: [
      fileEntry(choice.regular, choice.regular.variable && !choice.bold ? '400 800' : '400'),
      ...(choice.bold ? [fileEntry(choice.bold, '700')] : []),
    ],
  };
}

export function buildCustomisation(choice: FontChoice, rationale: string, now: Date) {
  const header = {
    format: 'agentica-customisation',
    formatVersion: FORMAT_VERSION,
    status: 'provisional',
    generatedAt: now.toISOString(),
    basedOn: {
      [tokensPackage.name]: tokensPackage.version,
      [componentsPackage.name]: componentsPackage.version,
    },
  };
  if (choice.kind === 'default') return { ...header, changes: [], decisions: [], instructions: [] };

  return {
    ...header,
    changes: [
      {
        token: 'primitive.fontFamily.base',
        $type: 'fontFamily',
        $value: fontStack(choice.family),
        previousValue: fontStack(DEFAULT_FAMILY),
        source: sourceOf(choice),
        warnings: hasBold(choice) ? [] : ['no-bold-weight'],
      },
    ],
    decisions: [
      {
        adrRequired: true,
        supersedes: 'ADR-021',
        subject: `Remplacer ${DEFAULT_FAMILY} par ${choice.family}`,
        rationale: rationale.trim() || null,
      },
    ],
    instructions: [
      'Modifier la valeur de primitive.fontFamily.base dans tokens/primitives.json, puis régénérer les sorties. Ne pas modifier les tokens sémantiques ni les composants.',
      `Chercher « ${DEFAULT_FAMILY} » dans le dépôt : le chargement de la police, les styles de texte Figma et la documentation la citent aussi. Ne pas changer « ${DEFAULT_FAMILY} Mono », qui dépend de primitive.fontFamily.mono.`,
      "Changer le token ne suffit pas : les composants héritent de la police de la page. Chaque produit doit charger la police et appliquer var(--agtc-semantic-typography-fontFamily) à l'élément body.",
      ...(choice.kind === 'file'
        ? ['Demander les fichiers de police à la personne et vérifier leur empreinte sha256 avant de les ajouter.']
        : []),
      "Rédiger un nouvel ADR qui remplace ADR-021, sans modifier ADR-021. Si rationale est null, demander la justification à la personne au lieu de l'inventer.",
      "Faire approuver le résultat par une personne avant toute fusion.",
    ],
  };
}

export function downloadJson(content: object, fileName: string): void {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(content, null, 2) + '\n'], { type: 'application/json' }),
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url));
}
