import { describe, expect, it } from 'vitest';
import { stripHtml } from './utils';

const formula = (source: string, escaped = source) =>
  `<span class="ql-formula" data-value="${escaped}"><span contenteditable="false">` +
  `<span class="katex"><math xmlns="http://www.w3.org/1998/Math/MathML"><semantics>` +
  `<mrow><mi>E</mi><mo>=</mo><mi>m</mi><msup><mi>c</mi><mn>2</mn></msup></mrow>` +
  `<annotation encoding="application/x-tex">${escaped}</annotation></semantics></math>` +
  `</span></span>﻿</span>`;

describe('stripHtml', () => {
  it('strips tags and decodes entities', () => {
    expect(stripHtml('<p><span>Tom &amp; Jerry</span></p>')).toBe('Tom & Jerry');
  });

  it('shows a formula as its LaTeX source once', () => {
    expect(stripHtml(`<p><span>Energy </span>${formula('E = mc^2')}</p>`)).toBe('Energy E = mc^2');
  });

  it('decodes escaped formula source', () => {
    expect(stripHtml(`<p>${formula('a < b', 'a &lt; b')}</p>`)).toBe('a < b');
  });

  it('separates a formula from adjacent text', () => {
    expect(stripHtml(`<p><span>Topic</span>${formula('x^2')}<span>end</span></p>`)).toBe('Topic x^2 end');
  });
});
