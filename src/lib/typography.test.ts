import { describe, expect, it } from 'vitest';
import {
  FONT_OPTIONS,
  clampFontSize,
  hasDecoration,
  matchFontOption,
  toggleDecoration,
} from './typography';

describe('matchFontOption', () => {
  it('returns empty for unset or unknown fonts', () => {
    expect(matchFontOption(undefined)).toBe('');
    expect(matchFontOption('Microsoft YaHei')).toBe('');
  });

  it('matches regardless of quoting and spacing', () => {
    const georgia = FONT_OPTIONS.find((o) => o.label === 'Georgia')!.value;
    expect(matchFontOption('"Georgia",  "Times New Roman" ,serif')).toBe(georgia);
  });
});

describe('toggleDecoration', () => {
  it('adds and removes a single line', () => {
    expect(toggleDecoration(undefined, 'underline')).toBe('underline');
    expect(toggleDecoration('underline', 'underline')).toBe('none');
    expect(toggleDecoration('none', 'line-through')).toBe('line-through');
  });

  it('combines underline and strikethrough', () => {
    expect(toggleDecoration('underline', 'line-through')).toBe('underline line-through');
    expect(toggleDecoration('underline line-through', 'underline')).toBe('line-through');
  });

  it('detects lines', () => {
    expect(hasDecoration('underline line-through', 'line-through')).toBe(true);
    expect(hasDecoration('none', 'underline')).toBe(false);
  });
});

describe('clampFontSize', () => {
  it('clamps and rounds', () => {
    expect(clampFontSize(4)).toBe(8);
    expect(clampFontSize(200)).toBe(72);
    expect(clampFontSize(15.6)).toBe(16);
    expect(clampFontSize(NaN)).toBe(14);
  });
});

describe('theme default font', () => {
  it('matches the System Sans picker option', async () => {
    const { default: theme } = await import('../vendor/simple-mind-map/src/theme/default.js');
    const systemSans = FONT_OPTIONS.find((o) => o.label === 'System Sans')!.value;
    for (const level of [theme.root, theme.second, theme.node, theme.generalization]) {
      expect(level.fontFamily).toBe(systemSans);
    }
    expect(theme.associativeLineTextFontFamily).toBe(systemSans);
  });
});
