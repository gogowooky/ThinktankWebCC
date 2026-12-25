import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const psccRoot = process.cwd();

function walkFiles(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === 'release') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, out);
    else out.push(full);
  }
  return out;
}

describe('PS1 host & Stage 1 architectural constraints', () => {
  it('stores all host/*.ps1 scripts with UTF-8 BOM and zero C# compilation (no Add-Type -TypeDefinition)', () => {
    const hostDir = path.join(psccRoot, 'host');
    const ps1Files = fs.readdirSync(hostDir).filter((f) => f.endsWith('.ps1'));
    expect(ps1Files.length).toBeGreaterThanOrEqual(5);

    for (const file of ps1Files) {
      const full = path.join(hostDir, file);
      const bytes = fs.readFileSync(full);
      expect(bytes[0], `${file} missing UTF-8 BOM byte 0`).toBe(0xef);
      expect(bytes[1], `${file} missing UTF-8 BOM byte 1`).toBe(0xbb);
      expect(bytes[2], `${file} missing UTF-8 BOM byte 2`).toBe(0xbf);

      const text = bytes.toString('utf8');
      expect(text).not.toMatch(/Add-Type\s+[^\r\n]*-TypeDefinition/i);
      expect(text).not.toMatch(/Add-Type\s+[^\r\n]*-MemberDefinition/i);
    }
  });

  it('contains zero self-compiled C# source files (.cs) or custom DLLs and zero API key SDK usage', () => {
    const allFiles = walkFiles(psccRoot);
    const forbiddenExts = allFiles.filter((f) => f.endsWith('.cs') || f.endsWith('.csproj') || f.endsWith('.dll'));
    expect(forbiddenExts).toEqual([]);

    const srcFiles = walkFiles(path.join(psccRoot, 'src'));
    for (const f of srcFiles) {
      const content = fs.readFileSync(f, 'utf8');
      expect(content, `${f} must not call external LLM REST APIs`).not.toMatch(
        /api\.openai\.com|api\.anthropic\.com|generativelanguage\.googleapis\.com/i,
      );
    }
  });

  it('avoids Windows PowerShell 5.1 runtime traps in host/*.ps1 (no TryGetValue [ref], no here-string AddScript)', () => {
    const hostDir = path.join(psccRoot, 'host');
    const ps1Files = fs.readdirSync(hostDir).filter((f) => f.endsWith('.ps1'));
    for (const file of ps1Files) {
      const text = fs.readFileSync(path.join(hostDir, file), 'utf8');
      expect(text, `${file} must not use generic .TryGetValue with [ref] (breaks in PS 5.1)`).not.toMatch(
        /\.TryGetValue\s*\(/i,
      );
      expect(text, `${file} must not pass here-strings to AddScript`).not.toMatch(
        /AddScript\s*\(\s*@['"]/,
      );
      // Any remaining [ref]$var must have a typed declaration like [Uri]$var = $null before it
      const refMatches = [...text.matchAll(/\[ref\]\$([A-Za-z_][A-Za-z0-9_]*)/g)];
      for (const m of refMatches) {
        const varName = m[1];
        expect(
          text,
          `${file} uses [ref]$${varName} without an explicit typed variable declaration`,
        ).toMatch(new RegExp(`\\[[A-Za-z0-9_.]+\\]\\$${varName}\\b`));
      }
    }
  });
});
