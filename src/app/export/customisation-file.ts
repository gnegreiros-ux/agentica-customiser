import { zipSync, strToU8 } from 'fflate';
import AGENT_INSTRUCTIONS from '../../../customisation/agent-instructions.json';
import AGENTICA from '../../../customisation/agentica-version.json';
import { DEFAULT_FAMILY, familyOf, FontChoice, WEIGHTS } from '../font/font-choice';

// PROPOSED FORMAT, not approved yet. Everything that knows the shape of the exported file is in
// this module. The tests validate the result against customisation/agentica-custom.schema.json.
// AGENTICA is generated with that schema: run `npm run schema` after updating @agentica-ds/tokens.
const SCHEMA_VERSION = '1.1.0';

export const JSON_NAME = 'agentica-custom.json';
export const ZIP_NAME = 'agentica-custom.zip';

export type ReplacingChoice = Exclude<FontChoice, { kind: 'default' }>;

export interface ExportDetails {
  readonly organisation: string;
  readonly systemName: string;
  readonly decidedBy: string;
  readonly rationale: string;
  readonly licence: string;
}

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

/** A JSON file, or a zip with the JSON and the fonts when the organisation supplies them. */
export function buildExport(choice: ReplacingChoice, details: ExportDetails): { name: string; blob: Blob } {
  const { entries, contents, weights } =
    choice.kind === 'file'
      ? filesOf(choice)
      : { entries: [], contents: {}, weights: choice.weights.map(String) };
  const customisation = {
    schemaVersion: SCHEMA_VERSION,
    agentica: AGENTICA,
    agentInstructions: AGENT_INSTRUCTIONS,
    organisation: { name: details.organisation.trim(), systemName: details.systemName.trim() },
    fonts: { base: fontOf(choice, entries, weights, details.licence) },
    decisions: [
      {
        topic: 'fonts',
        choice: `${familyOf(choice)} replaces ${DEFAULT_FAMILY}`,
        // null tells the agent to ask for the reason instead of inventing one.
        reason: details.rationale.trim() || null,
        decidedBy: details.decidedBy.trim(),
      },
    ],
  };
  const json = JSON.stringify(customisation, null, 2) + '\n';
  if (choice.kind === 'google') {
    return { name: JSON_NAME, blob: new Blob([json], { type: 'application/json' }) };
  }
  const zip = zipSync({ [JSON_NAME]: strToU8(json), ...contents }, { level: 0 });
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
