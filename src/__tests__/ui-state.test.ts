import { afterEach, describe, expect, it } from 'vitest';
import { getUi, resetUi, savedStack, setUi } from '../lib/ui';

describe('remembered app state', () => {
  afterEach(() => resetUi());

  it('restores a saved screen stack and drops one-off flags', () => {
    setUi({ stack: [{ name: 'home' }, { name: 'colleges', fresh: true } as never, { name: 'college', id: 3 } as never] });
    const st = savedStack();
    expect(st?.map((s) => s.name)).toEqual(['home', 'colleges', 'college']);
    expect((st?.[1] as { fresh?: boolean }).fresh).toBeUndefined();
  });

  it('ignores a stack with an unknown screen or nothing saved', () => {
    expect(savedStack()).toBeNull();
    setUi({ stack: [{ name: 'nowhere' } as never] });
    expect(savedStack()).toBeNull();
  });

  it('keeps college filters until cleared', () => {
    setUi({ explore: { q: 'delhi', kind: 'Government', state: 'Delhi', exam: '' } });
    expect(getUi().explore?.state).toBe('Delhi');
    resetUi();
    expect(getUi().explore).toBeUndefined();
  });
});
