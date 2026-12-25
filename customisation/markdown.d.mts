export const FILE_NAME: 'agentica-custom.md';
/** `script` is the text of apply.txt. */
export function buildMarkdown(custom: object, script: string): string;
/** The choices written in the file. Throws when it holds none. */
export function readMarkdown(markdown: string): any;
