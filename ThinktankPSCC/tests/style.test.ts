import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  BORDER_SCROLLBAR_STATUS_DEFINITIONS,
  convertLegacyColorCsv,
  convertLegacyColorTuple,
  createDefaultRegistry,
  createStyleSpec,
  formatColorValue,
  formatStyleSpec,
  parseColorBindingTable,
  parseColorValue,
  parseOptionalColorValue,
  parseStyleSpecString,
  serializeColorBindingTable,
  StyleParseError,
  validateStyleSpec,
} from '../src/index.ts';

describe('StyleSpec, ColorValue (5 forms), independent Border/Scrollbar, and legacy CSV conversion', () => {
  it('parses and normalizes all 5 color specification forms', () => {
    // 1. Hex (3, 4, 6, 8 digits)
    expect(parseColorValue('#abc')).toEqual({ kind: 'color', hex: '#aabbcc' });
    expect(parseColorValue('#f0a8')).toEqual({ kind: 'color', hex: '#ff00aa88' });
    expect(parseColorValue('#1E1e1E')).toEqual({ kind: 'color', hex: '#1e1e1e' });
    expect(parseColorValue('#4BA402FF')).toEqual({ kind: 'color', hex: '#4ba402ff' });

    // 2. CSS Named color
    expect(parseColorValue('Red')).toEqual({ kind: 'color', hex: '#ff0000' });
    expect(parseColorValue('rebeccapurple')).toEqual({ kind: 'color', hex: '#663399' });

    // 3. rgb() / rgba()
    expect(parseColorValue('rgb(30, 30, 30)')).toEqual({ kind: 'color', hex: '#1e1e1e' });
    expect(parseColorValue('rgba(255, 0, 128, 0.5)')).toEqual({ kind: 'color', hex: '#ff008080' });
    expect(parseColorValue('rgb(100% 0% 0% / 50%)')).toEqual({ kind: 'color', hex: '#ff000080' });

    // 4. hsl() / hsla()
    expect(parseColorValue('hsl(0, 100%, 50%)')).toEqual({ kind: 'color', hex: '#ff0000' });
    expect(parseColorValue('hsl(120, 100%, 50%)')).toEqual({ kind: 'color', hex: '#00ff00' });
    expect(parseColorValue('hsla(240, 100%, 50%, 0.5)')).toEqual({ kind: 'color', hex: '#0000ff80' });

    // 5. Theme reference var(--tt-...) kept unresolved as reference
    const themeRef = parseColorValue('var(--tt-accent-primary)');
    expect(themeRef).toEqual({ kind: 'var', token: '--tt-accent-primary' });
    expect(formatColorValue(themeRef)).toBe('var(--tt-accent-primary)');

    // Rejects non-tt var() or invalid color
    expect(() => parseColorValue('var(--other-color)')).toThrowError(StyleParseError);
    expect(() => parseColorValue('#12345')).toThrowError(StyleParseError);
    expect(() => parseColorValue('not-a-color')).toThrowError(StyleParseError);
  });

  it('distinguishes unset (inherit -> undefined) from explicit transparent', () => {
    expect(parseOptionalColorValue(undefined)).toBeUndefined();
    expect(parseOptionalColorValue('')).toBeUndefined();
    expect(parseOptionalColorValue('undefined')).toBeUndefined();
    expect(parseOptionalColorValue('inherit')).toBeUndefined();

    const transparent = parseOptionalColorValue('transparent');
    expect(transparent).toEqual({ kind: 'transparent' });
    expect(formatColorValue(undefined)).toBe('inherit');
    expect(formatColorValue(transparent)).toBe('transparent');

    const styleWithTransparent = parseStyleSpecString('fg=inherit;bg=transparent;attrs=bold|underline');
    expect(styleWithTransparent.foreground).toBeUndefined();
    expect(styleWithTransparent.background).toEqual({ kind: 'transparent' });
    expect(styleWithTransparent.attributes).toEqual(['bold', 'underline']);
    expect(formatStyleSpec(styleWithTransparent)).toBe('bg=transparent;attrs=bold|underline');
  });

  it('enforces the 4-word attribute vocabulary and forbids nested border/scrollbar in StyleSpec', () => {
    const valid = createStyleSpec({
      foreground: '#1e1e1e',
      background: 'var(--tt-surface)',
      attributes: ['underline', 'bold', 'italic', 'strikethrough'],
    });
    expect(valid.attributes).toEqual(['bold', 'italic', 'underline', 'strikethrough']);

    expect(() =>
      validateStyleSpec({
        foreground: '#000000',
        attributes: ['blink'],
      }),
    ).toThrowError(StyleParseError);

    expect(() =>
      validateStyleSpec({
        foreground: '#000000',
        attributes: [],
        border: { foreground: '#ccc' },
      }),
    ).toThrowError(/disallowed property "border"/);

    expect(() =>
      validateStyleSpec({
        foreground: '#000000',
        attributes: [],
        scrollbar: { background: '#eee' },
      }),
    ).toThrowError(/disallowed property "scrollbar"/);
  });

  it('defines Border and Scrollbar as independent Statuses with no nesting in StyleSpec', () => {
    const registry = createDefaultRegistry();
    expect(BORDER_SCROLLBAR_STATUS_DEFINITIONS.length).toBeGreaterThanOrEqual(14);

    for (const target of [
      'ThinktankPanel',
      'SeedsPanel',
      'WorkingSettingPanel',
      'WorkingPanel',
      'HarvestPanel',
      'ToolBar',
      'TextEditor',
    ]) {
      const border = registry.getStatus(`${target}.Border.Style`);
      const scrollbar = registry.getStatus(`${target}.Scrollbar.Style`);
      expect(border).toBeDefined();
      expect(border?.type).toBe('style');
      expect(border?.writable).toBe(true);
      expect(border?.persist).toBe(true);
      expect(border?.scope).toBe('pc');

      expect(scrollbar).toBeDefined();
      expect(scrollbar?.type).toBe('style');
      expect(scrollbar?.writable).toBe(true);
      expect(scrollbar?.persist).toBe(true);
      expect(scrollbar?.scope).toBe('pc');
    }
  });

  it('mechanically converts legacy CSV rows (Color, BgColor, Attrs) and ThinktankWebCC DefaultColor.md', () => {
    const tuple = convertLegacyColorTuple('#4ba402ff', 'undefined', 'underline|bold');
    expect(tuple).toEqual({
      foreground: { kind: 'color', hex: '#4ba402ff' },
      attributes: ['bold', 'underline'],
    });
    expect(tuple.background).toBeUndefined();

    const candidatePaths = [
      path.resolve(process.cwd(), '..', 'docs', 'DefaultColor.md'),
      path.resolve(process.cwd(), '..', 'gogowooky', 'ThinktankWebCC', 'docs', 'DefaultColor.md'),
    ];
    const defaultColorPath = candidatePaths.find((p) => fs.existsSync(p)) ?? candidatePaths[0];
    const csvText = fs.readFileSync(defaultColorPath, 'utf8');
    const converted = convertLegacyColorCsv(csvText);

    expect(converted.errors).toEqual([]);
    expect(converted.entries.length).toBe(53);

    const registry = createDefaultRegistry();
    for (const entry of converted.entries) {
      const status = registry.getStatus(entry.psccStatusId);
      expect(status, `expected PSCC style status ${entry.psccStatusId}`).toBeDefined();
      expect(status?.type).toBe('style');
      expect(status?.default).toEqual(entry.style);
    }
  });

  it('writes back ColorBindings in new StyleSpec format only and round-trips cleanly', () => {
    const entries = [
      {
        statusId: 'TextEditor.Text.Style',
        style: createStyleSpec({ foreground: '#1e1e1e', background: 'var(--tt-bg)' }),
      },
      {
        statusId: 'WorkingPanel.Border.Style',
        style: createStyleSpec({ foreground: 'var(--tt-border)', background: 'transparent', attributes: ['bold'] }),
      },
    ];
    const serialized = serializeColorBindingTable(entries);
    expect(serialized).toContain('> statusId, styleSpec');
    expect(serialized).toContain('TextEditor.Text.Style, fg=#1e1e1e;bg=var(--tt-bg)');
    expect(serialized).toContain('WorkingPanel.Border.Style, fg=var(--tt-border);bg=transparent;attrs=bold');

    const reparsed = parseColorBindingTable(serialized);
    expect(reparsed.errors).toEqual([]);
    expect(reparsed.entries).toEqual(entries);
  });
});

