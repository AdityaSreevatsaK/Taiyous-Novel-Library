import { describe, expect, it } from 'vitest';
import { mapWithConcurrency } from '../src/lib/network-pool';

describe('bounded worker failure', () => {
  it('stops scheduling after failure and drains started requests before rejection', async () => {
    const started: number[] = [];
    let release!: () => void;
    const other = new Promise<void>(resolve => { release = resolve; });
    const error = new Error('Snapshot changed');
    let rejected = false;
    const result = mapWithConcurrency([0, 1, 2, 3], 2, async item => {
      started.push(item);
      if (item === 0) throw error;
      await other;
      return item;
    }).catch(reason => { rejected = true; return reason; });
    await Promise.resolve();
    await Promise.resolve();
    expect(started).toEqual([0, 1]);
    expect(rejected).toBe(false);
    release();
    expect(await result).toBe(error);
    expect(started).toEqual([0, 1]);
  });
});
