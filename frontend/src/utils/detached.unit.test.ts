import { afterEach, describe, expect, it, vi } from 'vitest';

import { detached } from './detached';

afterEach(() => vi.restoreAllMocks());

describe('detached', () => {
  it('ignores a result that is not a promise', () => {
    expect(() => detached(undefined)).not.toThrow();
  });

  it('logs a rejection instead of leaving it unhandled', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const failure = new Error('navigation failed');

    detached(Promise.reject(failure));
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(error).toHaveBeenCalledWith(failure);
  });

  it('logs nothing when the promise resolves', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    detached(Promise.resolve('done'));
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(error).not.toHaveBeenCalled();
  });
});
