/** Default look of a newly spawned floating topic. */
export const FLOATING_TOPIC_STYLE = {
  shape: 'roundedRectangle',
  fillColor: '#f8fafc',
  color: '#1e293b',
  borderColor: '#94a3b8',
  borderWidth: 2,
} as const;

/**
 * Turn a floating topic's node data into a regular attached topic: drop the
 * floating flag and its fixed position, and drop style values that are still
 * the floating defaults so the topic picks up its new branch's theme styling.
 * Styles the user changed are kept. Mutates and returns `data`.
 */
export function clearFloatingData<T extends Record<string, any>>(data: T): T {
  delete data.isFloating;
  delete data.customLeft;
  delete data.customTop;
  for (const [key, value] of Object.entries(FLOATING_TOPIC_STYLE)) {
    if (data[key] === value) delete data[key];
  }
  return data;
}
