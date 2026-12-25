import { zipSync, strToU8 } from 'fflate';
import AGENT_INSTRUCTIONS from '../../../customisation/agent-instructions.json';
import APPLY_SCRIPT from './apply.txt' with { loader: 'text' };
import AGENTICA from '../../../customisation/agentica-version.json';
import { ROUND_TO, STEPS, toRem, TypeScale } from '../scale/type-scale';
import { ColorsExport } from '../color/palette';
import { HandName, Structure } from '../names/token-names';
import { Change } from '../steps/customisation';
import { FontChoice, WEIGHTS } from '../font/font-choice';

// PROPOSED FORMAT, not approved yet. Everything that knows the shape of the exported file is in
// this module. The tests validate the result against customisation/agentica-custom.schema.json.
// AGENTICA is generated with that schema: run `npm run schema` after updating @agentica-ds/tokens.
const SCHEMA_VERSION = '1.2.0';

export const JSON_NAME = 'agentica-custom.json';
export const SCRIPT_NAME = 'apply.mjs';
export const ZIP_NAME = 'agentica-custom.zip';

export type ReplacingChoice = Exclude<FontChoice, { kind: 'default' }>;

interface FileEntry {
  readonly path: string;
  readonly weight: string;
  readonly style: 'normal';
  readonly sha256: string;
}

const slug = (family: string): string =>
  family
    .normalize('NFD')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase() || 'font';

/** Font entries of the JSON, the weights they serve, and the bytes to put at each path. */
function filesOf(choice: Extract<FontChoice, { kind: 'file' }>) {
  const { family, regular, bold } = choice;
  const entries: FileEntry[] = [];
  const weights: number[] = [];
  const contents: Record<string, Uint8Array> = {};
  const add = (file: typeof regular, label: string, served: readonly number[]): void => {
    const path = `fonts/${slug(family)}-${label}.${file.format}`;
    contents[path] = new Uint8Array(file.data);
    // A variable font serves a range, written as in CSS: "400 800".
    const weight = [...new Set([served[0], served.at(-1)])].join(' ');
    entries.push({ path, weight, style: 'normal', sha256: file.sha256 });
    weights.push(...served);
  };
  if (regular.variable) add(regular, 'variable', bold ? [400, 500] : WEIGHTS);
  else add(regular, '400', [400]);
  if (bold) add(bold, '700', [700]);
  return { entries, contents, weights: weights.map(String) };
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
    Record<'organisation' | 'systemName' | 'decidedBy' | 'licence' | Change['reason'], string>
  >;
}

/** A zip with the JSON, the script that applies it, and the fonts the organisation supplies. */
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
}: ExportInput): {
  name: string;
  blob: Blob;
} {
  const font = choice.kind === 'default' ? null : choice;
  const { entries, contents, weights } =
    font?.kind === 'file'
      ? filesOf(font)
      : { entries: [], contents: {}, weights: font?.weights.map(String) ?? [] };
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
    agentInstructions: AGENT_INSTRUCTIONS,
    organisation: { name: fields.organisation.trim(), systemName: fields.systemName.trim() },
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
    decisions: changes.map(({ topic, summary, reason }) => ({
      topic,
      choice: summary,
      // null tells the agent to ask for the reason instead of inventing one.
      reason: fields[reason].trim() || null,
      decidedBy: fields.decidedBy.trim(),
    })),
  };
  const json = JSON.stringify(customisation, null, 2) + '\n';
  const zip = zipSync({
    [JSON_NAME]: strToU8(json),
    [SCRIPT_NAME]: strToU8(APPLY_SCRIPT),
    ...contents,
  });
  return { name: ZIP_NAME, blob: new Blob([zip as BlobPart], { type: 'application/zip' }) };
}

export function download({ name, blob }: { name: string; blob: Blob }): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url));
}
