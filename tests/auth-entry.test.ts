import { describe, expect, it } from 'vitest';
import { rememberSignIn, consumeSignInRoute } from '../src/lib/auth-entry';
function memoryStorage(): Storage {
  const values = new Map<string,string>();
  return { getItem: key => values.get(key) ?? null, setItem: (key,value) => {values.set(key,value);},
    removeItem: key => {values.delete(key);}, clear: () => values.clear(),
    get length() {return values.size;}, key: index => [...values.keys()][index] ?? null };
}
describe('production OAuth entry guard', () => {
  it('allows one automatic redirect and restores only a local route on success', () => {
    const storage = memoryStorage();
    expect(rememberSignIn(storage,'/novels/example/read/chapter-2',true)).toBe(true);
    expect(rememberSignIn(storage,'/',true)).toBe(false);
    expect(rememberSignIn(storage,'/',false)).toBe(true);
    expect(consumeSignInRoute(storage)).toBe('/novels/example/read/chapter-2');
    expect(rememberSignIn(storage,'/',true)).toBe(true);
  });
  it('allows manual retry and rejects external/API return paths', () => {
    const storage = memoryStorage();
    for (const path of ['//evil.example','https://evil.example','/api/oauth/login','/\\evil.example']) {
      expect(rememberSignIn(storage,path,false)).toBe(true);
      expect(consumeSignInRoute(storage)).toBe('/');
    }
  });
  it('never automatically redirects if browser storage is blocked', () => {
    const storage = memoryStorage();
    storage.setItem = () => {throw new Error('blocked');};
    expect(rememberSignIn(storage,'/',true)).toBe(false);
    expect(rememberSignIn(storage,'/',false)).toBe(true);
  });
});
