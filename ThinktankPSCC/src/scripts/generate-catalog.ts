import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateCatalogMarkdown } from '../catalog/generator.ts';
import { createDefaultRegistry } from '../definitions/index.ts';
import { createDefaultHandlerRegistry } from '../handlers/index.ts';
import { migrateLegacyShortcutTable } from '../keybindings/migrator.ts';
import { parseKeyBindingsTable } from '../keybindings/parser.ts';

const PSCC_ADDITIONAL_KEYBINDING_LINES = [
  '*, *, *, Alt+1, toggle ThinktankPanel.Area.IsOpen, Thinktankパネル開閉（閉じたパネル再オープン）',
  '*, *, *, Alt+2, toggle SeedsPanel.Area.IsOpen, Seedsパネル開閉（閉じたパネル再オープン）',
  '*, *, *, Alt+3, toggle WorkingSettingPanel.Area.IsOpen, Working設定パネル開閉（閉じたパネル再オープン）',
  '*, *, *, Alt+4, toggle HarvestPanel.Area.IsOpen, Harvestパネル開閉（閉じたパネル再オープン）',
];

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..', '..');

const candidateShortcutPaths = [
  path.resolve(projectRoot, '..', 'docs', 'DefaultShortcut.md'),
  path.resolve(projectRoot, '..', 'gogowooky', 'ThinktankWebCC', 'docs', 'DefaultShortcut.md'),
];
const defaultLegacyShortcutPath =
  candidateShortcutPaths.find((p) => fs.existsSync(p)) ?? candidateShortcutPaths[0];

const legacyShortcutPath = process.argv[2] ?? defaultLegacyShortcutPath;
const docsDir = path.join(projectRoot, 'docs');
fs.mkdirSync(docsDir, { recursive: true });

const registry = createDefaultRegistry();
const handlers = createDefaultHandlerRegistry(registry);

const legacyText = fs.readFileSync(legacyShortcutPath, 'utf8');
const migrated = migrateLegacyShortcutTable(legacyText, registry);

const combinedTableText = `${migrated.psccTableText.trimEnd()}\n${PSCC_ADDITIONAL_KEYBINDING_LINES.join('\n')}\n`;
const parsedCombined = parseKeyBindingsTable(combinedTableText, registry);
if (parsedCombined.errors.length > 0) {
  throw new Error(`Invalid PSCC additional keybindings: ${parsedCombined.errors.map((e) => e.reason).join('; ')}`);
}

const keyBindingsOut = path.join(docsDir, 'DefaultKeyBindings.md');
fs.writeFileSync(keyBindingsOut, combinedTableText, 'utf8');

const catalogMd = generateCatalogMarkdown(registry, parsedCombined.bindings, handlers);
const catalogOut = path.join(docsDir, 'ActionStatusCatalog.md');
fs.writeFileSync(catalogOut, catalogMd, 'utf8');

console.log(`Generated: ${keyBindingsOut} (${parsedCombined.bindings.length} bindings, ${migrated.unconvertible.length} unconvertible)`);
console.log(`Generated: ${catalogOut} (${registry.listActions().length} actions, ${registry.listStatuses().length} statuses)`);
if (migrated.unconvertible.length > 0) {
  console.log('Unconvertible rows:');
  for (const row of migrated.unconvertible) {
    console.log(`  L${row.lineNumber}: ${row.legacyAction} — ${row.reason}`);
  }
}
if (migrated.duplicates.length > 0) {
  console.log('Duplicate rows noticed:');
  for (const dup of migrated.duplicates) {
    console.log(`  L${dup.lineNumber} duplicates L${dup.firstLineNumber}`);
  }
}
