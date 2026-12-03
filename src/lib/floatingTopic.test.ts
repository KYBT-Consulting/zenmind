import { describe, expect, it } from 'vitest';
import { FLOATING_TOPIC_STYLE, clearFloatingData } from './floatingTopic';

describe('clearFloatingData', () => {
  it('removes the floating flag, fixed position and default floating styles', () => {
    const data = {
      text: 'Idea',
      isFloating: true,
      customLeft: 120,
      customTop: -40,
      ...FLOATING_TOPIC_STYLE,
    };
    expect(clearFloatingData(data)).toEqual({ text: 'Idea' });
  });

  it('keeps styles the user changed', () => {
    const data = {
      text: 'Idea',
      isFloating: true,
      ...FLOATING_TOPIC_STYLE,
      fillColor: '#e11d48',
      shape: 'diamond',
    };
    expect(clearFloatingData(data)).toEqual({
      text: 'Idea',
      fillColor: '#e11d48',
      shape: 'diamond',
    });
  });
});
