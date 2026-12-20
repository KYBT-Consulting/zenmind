import { describe, expect, it } from 'vitest';
import { tabTooltip } from './TabBar';

describe('tabTooltip', () => {
  it('shows the name and the full path of a saved map', () => {
    expect(tabTooltip({ title: 'Plan', filePath: '/home/me/Maps/Plan.zenmind' }, true)).toBe(
      'Plan\n/home/me/Maps/Plan.zenmind'
    );
    expect(tabTooltip({ title: 'Plan', filePath: 'C:\\Users\\me\\Plan.zenmind' }, true)).toBe(
      'Plan\nC:\\Users\\me\\Plan.zenmind'
    );
  });

  it('says when a desktop map has no file yet', () => {
    expect(tabTooltip({ title: 'Untitled Mind Map' }, true)).toBe('Untitled Mind Map\nNot saved to a file yet');
  });

  it('shows only the name on the web, where there are no paths', () => {
    expect(tabTooltip({ title: 'Plan' }, false)).toBe('Plan');
    expect(tabTooltip({ title: '' }, false)).toBe('Untitled');
  });
});
