// Guardrail for Agentica's rules 3 and 4: no hard-coded style, no primitive token in a style.
// 1–3 px are allowed: borders, focus rings and the visually-hidden recipe, as in Agentica.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const RULES = [
  [/#[0-9a-f]{3,8}\b(?=\s*[;,)}])/i, 'couleur hexadécimale'],
  [/\b(?:rgb|hsl|oklch)a?\(/i, 'couleur codée en dur'],
  [/var\(--agtc-primitive-/, 'token primitif'],
  [/(?<![\w.])(?:[4-9]|\d{2,})(?:\.\d+)?px\b/, 'valeur px codée en dur'],
  [/(?<![\w-])\d*\.?\d+r?em\b(?!\s*')/, 'valeur em ou rem codée en dur'],
  [/font-family:(?!\s*(?:var\(|inherit))/, 'police codée en dur'],
];

let count = 0;
for (const entry of readdirSync('src', { recursive: true })) {
  const path = join('src', entry);
  if (!/\.(css|html|ts)$/.test(path)) continue;
  readFileSync(path, 'utf8').split('\n').forEach((line, index) => {
    for (const [pattern, label] of RULES) {
      if (/^\s*(\/\/|\*)/.test(line) || line.includes('audit-ignore') || !pattern.test(line)) continue;
      count++;
      console.error(`${path}:${index + 1} ${label} : ${line.trim()}`);
    }
  });
}
if (count) process.exit(1);
console.log('Styles conformes : tokens sémantiques ou de composant seulement.');
