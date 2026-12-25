import AGENTICA from '../../../customisation/agentica-version.json';
import APPLY_SCRIPT from '../../../customisation/apply.txt' with { loader: 'text' };
import { buildMarkdown, FILE_NAME } from '../../../customisation/markdown.mjs';
import { cleanPath } from '../core/local-file';
import { Logos } from '../core/logo';
import { ROUND_TO, STEPS, toRem, TypeScale } from '../scale/type-scale';
import { ColorsExport } from '../color/palette';
import { HandName, Structure } from '../names/token-names';
import { Change } from '../steps/customisation';
import { FontChoice, WEIGHTS } from '../font/font-choice';

// PROPOSED FORMAT, not approved yet. Everything that knows the shape of the exported file is in
// this module. The tests validate the result against customisation/agentica-custom.schema.json.
// AGENTICA is generated with that schema: run `npm run schema` after updating @agentica-ds/tokens.
const SCHEMA_VERSION = '2.1.0';

export type ReplacingChoice = Exclude<FontChoice, { kind: 'default' }>;

interface FileEntry {
  /** Where the file is on the computer of the person, as they typed it. */
  readonly path: string;
  readonly weight: string;
  readonly style: 'normal';
  readonly sha256: string;
}

/** Font entries of the file and the weights they serve. The fonts stay where they are. */
function filesOf(
  { regular, bold }: Extract<FontChoice, { kind: 'file' }>,
  regularPath: string,
  boldPath: string,
) {
  const entries: FileEntry[] = [];
  const weights: number[] = [];
  const add = (file: typeof regular, path: string, served: readonly number[]): void => {
    // A variable font serves a range, written as in CSS: "400 800".
    const weight = [...new Set([served[0], served.at(-1)])].join(' ');
    entries.push({ path: cleanPath(path), weight, style: 'normal', sha256: file.sha256 });
    weights.push(...served);
  };
  add(regular, regularPath, !regular.variable ? [400] : bold ? [400, 500] : WEIGHTS);
  if (bold) add(bold, boldPath, [700]);
  return { entries, weights: weights.map(String) };
}

function fontOf(
  choice: ReplacingChoice,
  entries: readonly FileEntry[],
  weights: readonly string[],
  licence: string,
) {
  const common = { family: choice.family, fallback: ['system-ui', 'sans-serif'] };
  return choice.kind === 'google'
    ? { ...common, source: 'google', weights }
    : {
        ...common,
        source: 'file',
        weights,
        license: licence.trim(),
        files: entries,
      };
}

const typeScaleOf = ({ base, ratio, sizes }: TypeScale) => ({
  method: { basePx: base, ratio, roundToPx: ROUND_TO },
  fontSize: Object.fromEntries(STEPS.map((step) => [step, toRem(sizes[step])])),
});

export interface ExportInput {
  readonly choice: FontChoice;
  readonly scale: TypeScale;
  readonly prefix: string;
  readonly structure: Structure | null;
  readonly handNames: readonly HandName[];
  readonly colors: ColorsExport;
  readonly components: Readonly<Record<string, string>>;
  /** Only what differs from Agentica is written: one decision for each change. */
  readonly changes: readonly Change[];
  readonly fields: Readonly<
    Record<
      | 'organisation'
      | 'logoPath'
      | 'logoDarkPath'
      | 'leadName'
      | 'leadTitle'
      | 'licence'
      | 'regularPath'
      | 'boldPath'
      | Change['reason'],
      string
    >
  >;
  /** The icon library is chosen later, with the agent. */
  readonly iconsLater: boolean;
  readonly systemName: string;
  readonly decidedBy: string;
  readonly logos: Logos;
}

/** One Markdown file: the instructions, the choices and the script that applies them. */
export function buildExport({
  choice,
  scale,
  prefix,
  structure,
  handNames,
  colors,
  components,
  changes,
  fields,
  iconsLater,
  systemName,
  decidedBy,
  logos: { logo, logoDark },
}: ExportInput): {
  name: string;
  blob: Blob;
} {
  const font = choice.kind === 'default' ? null : choice;
  const { entries, weights } =
    font?.kind === 'file'
      ? filesOf(font, fields.regularPath, fields.boldPath)
      : { entries: [], weights: font?.weights.map(String) ?? [] };
  const changed = (topic: Change['topic']) => changes.some((change) => change.topic === topic);
  const aliases = (structure || handNames.length) && {
    ...(structure && { structure }),
    ...(handNames.length && {
      custom: Object.fromEntries(handNames.map(({ name, token }) => [name, token])),
    }),
  };
  const customisation = {
    schemaVersion: SCHEMA_VERSION,
    agentica: AGENTICA,
    organisation: {
      name: fields.organisation.trim(),
      systemName,
      // Without a logo, the script tells the agent to ask for one.
      ...(logo && {
        logo: {
          path: cleanPath(fields.logoPath),
          sha256: logo.sha256,
          ...(logoDark && {
            dark: { path: cleanPath(fields.logoDarkPath), sha256: logoDark.sha256 },
          }),
        },
      }),
      lead: { name: fields.leadName.trim(), title: fields.leadTitle.trim() },
    },
    ...(changed('naming') && { naming: { prefix, ...(aliases && { aliases }) } }),
    ...(font && { fonts: { base: fontOf(font, entries, weights, fields.licence) } }),
    ...(changed('typeScale') && { typeScale: typeScaleOf(scale) }),
    ...(changed('colors') && { colors }),
    ...(changed('components') && {
      components: Object.fromEntries(
        Object.entries(components).map(([token, name]) => [
          token,
          name === 'transparent' ? name : `{semantic.${name}}`,
        ]),
      ),
    }),
    // Not a decision: Lucide stays in place in both cases.
    icons: { library: iconsLater ? 'undecided' : 'lucide' },
    decisions: changes.map(({ topic, summary, reason }) => ({
      topic,
      choice: summary,
      // null tells the agent to ask for the reason instead of inventing one.
      reason: fields[reason].trim() || null,
      decidedBy,
    })),
  };
  const text = buildMarkdown(customisation, APPLY_SCRIPT);
  return { name: FILE_NAME, blob: new Blob([text], { type: 'text/markdown' }) };
}

export function download({ name, blob }: { name: string; blob: Blob }): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url));
}
