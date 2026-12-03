export interface FontOption {
  label: string;
  /** CSS font-family stack; empty string means "use the theme default". */
  value: string;
}

/**
 * Font stacks offered in the font picker. Each stack ends in a generic
 * family so it degrades gracefully on platforms missing the named fonts.
 */
export const FONT_OPTIONS: FontOption[] = [
  { label: 'Theme default', value: '' },
  { label: 'System Sans', value: 'system-ui, -apple-system, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif' },
  { label: 'Inter', value: 'Inter, system-ui, sans-serif' },
  { label: 'Arial', value: 'Arial, Helvetica, sans-serif' },
  { label: 'Verdana', value: 'Verdana, Geneva, sans-serif' },
  { label: 'Trebuchet MS', value: 'Trebuchet MS, Helvetica, sans-serif' },
  { label: 'Georgia', value: 'Georgia, Times New Roman, serif' },
  { label: 'Times New Roman', value: 'Times New Roman, Times, serif' },
  { label: 'Monospace', value: 'JetBrains Mono, ui-monospace, Menlo, Consolas, monospace' },
  { label: 'Courier New', value: 'Courier New, Courier, monospace' },
  { label: 'Comic Sans MS', value: 'Comic Sans MS, Comic Sans, cursive' },
  { label: 'Impact', value: 'Impact, Haettenschweiler, Arial Narrow Bold, sans-serif' },
];

/** Value of the picker option matching a font-family, or '' when it is not one of ours. */
export function matchFontOption(fontFamily: string | undefined): string {
  if (!fontFamily) return '';
  const norm = (s: string) => s.replace(/["']/g, '').replace(/\s*,\s*/g, ',').trim().toLowerCase();
  const target = norm(fontFamily);
  return FONT_OPTIONS.find((o) => o.value && norm(o.value) === target)?.value ?? '';
}

export const FONT_SIZE_MIN = 8;
export const FONT_SIZE_MAX = 72;

export function clampFontSize(size: number): number {
  if (!Number.isFinite(size)) return 14;
  return Math.min(FONT_SIZE_MAX, Math.max(FONT_SIZE_MIN, Math.round(size)));
}

export type DecorationLine = 'underline' | 'line-through';

export function hasDecoration(textDecoration: string | undefined, line: DecorationLine): boolean {
  return (textDecoration || '').split(/\s+/).includes(line);
}

/**
 * Toggle one decoration line while keeping the other, so underline and
 * strikethrough can be combined. Returns 'none' when no line remains.
 */
export function toggleDecoration(textDecoration: string | undefined, line: DecorationLine): string {
  const order: DecorationLine[] = ['underline', 'line-through'];
  const active = new Set(order.filter((l) => hasDecoration(textDecoration, l)));
  if (active.has(line)) active.delete(line);
  else active.add(line);
  const result = order.filter((l) => active.has(l)).join(' ');
  return result || 'none';
}
