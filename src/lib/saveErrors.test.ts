import { describe, expect, it } from 'vitest';
import { explainSaveError } from './saveErrors';

describe('explainSaveError', () => {
  it('explains known codes from the desktop save command', () => {
    const full = explainSaveError({ code: 'disk_full', message: 'No space left on device (os error 28)' }, 'Plan.zenmind');
    expect(full.text).toBe(
      'Couldn\'t save "Plan.zenmind": the disk is full. Free up some space, or save to another drive.'
    );
    expect(full.offerSaveAs).toBe(true);
  });

  it("doesn't offer Save As when retrying is the fix", () => {
    expect(explainSaveError({ code: 'in_use', message: 'os error 32' }).offerSaveAs).toBe(false);
  });

  it('falls back to the raw message for unknown errors', () => {
    const result = explainSaveError(new Error('boom'), 'Plan.zenmind');
    expect(result.text).toBe('Couldn\'t save "Plan.zenmind" (boom). Try Save As to save it somewhere else.');
    expect(result.offerSaveAs).toBe(true);
    expect(explainSaveError('plain string').text).toBe(
      "Couldn't save the file (plain string). Try Save As to save it somewhere else."
    );
    expect(explainSaveError({ code: 'other', message: 'weird' }).text).toContain('(weird)');
  });

  it('words export failures as exports', () => {
    expect(explainSaveError({ code: 'disk_full', message: '' }, 'Plan.png', 'export').text).toBe(
      'Couldn\'t export "Plan.png": the disk is full. Free up some space, or save to another drive.'
    );
    expect(explainSaveError(new Error('boom'), undefined, 'export').text).toBe(
      "Couldn't export the file (boom). Try exporting it to another folder."
    );
  });
});
