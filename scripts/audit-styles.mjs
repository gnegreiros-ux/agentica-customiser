// Guardrail for Agentica's rules 3 and 4: no hard-coded style, no primitive token in a style.
// 1–3 px are allowed: borders, focus rings and the visually-hidden recipe, as in Agentica.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const RULES = [
  [/#[0-9a-f]{3,8}\b(?=\s*[;,)}])/i, 'hex color'],
  [/\b(?:rgb|hsl|oklch)a?\(/i, 'hard-coded color'],
  [/var\(--agtc-primitive-/, 'primitive token'],
  [/(?<![\w.])(?:[4-9]|\d{2,})(?:\.\d+)?px\b/, 'hard-coded px value'],
  [/(?<![\w-])\d*\.?\d+r?em\b(?!\s*')/, 'hard-coded em or rem value'],
  [/font-family:(?!\s*(?:var\(|inherit))/, 'hard-coded font'],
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
console.log('Styles pass: semantic and component tokens only.');
