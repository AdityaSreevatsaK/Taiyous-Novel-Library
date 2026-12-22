import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  deleteCloudNovel, discoverHostedOAuthSession, fetchCloudCatalog, fetchCloudEpub, fetchVersionedPersonalState,
  fetchVersionedReadingProgress, hostedEpubExists, safePersonalSyncFailure, uploadPrivateDatasetFiles,
  writeRevisionedPersonal, type CloudEntry, type CloudSession,
} from '../src/lib/cloud';
import { fetchCloudCollections } from '../src/lib/collections';
import {
  isSessionExpired, markSessionActive, markSessionExpired, SessionExpiredError, subscribeSessionExpiry,
} from '../src/lib/session-expiry';

const repo = 'reader/private-library';
const id = '0123456789abcdef01234567';
const oauth: CloudSession = { via: 'oauth', accessToken: '', username: 'reader', expiresAt: Number.MAX_SAFE_INTEGER };
const manual: CloudSession = { accessToken: 'test-only', username: 'reader', expiresAt: Number.MAX_SAFE_INTEGER };
const entry: CloudEntry = { id, epubPath: `data/novels/${id}/source.epub`, metadata: {
  id, title: 'Cloud Novel', author: 'Writer', originalFileName: 'novel.epub', importedAt: 1, progress: 0, size: 1 } };
const reply = (status: number, body: unknown = {}) => new Response(JSON.stringify(body),
  { status, headers: { 'content-type': 'application/json' } });
const stubReplies = (...responses: Response[]) => {
  const request = vi.fn();
  for (const response of responses) request.mockResolvedValueOnce(response);
  vi.stubGlobal('fetch', request);
  return request;
};

beforeEach(() => markSessionActive());
afterEach(() => vi.unstubAllGlobals());

describe('expired private sign-in', () => {
  const calls: Array<[string, () => Promise<unknown>]> = [
    ['catalogue', () => fetchCloudCatalog(repo, oauth)],
    ['EPUB download', () => fetchCloudEpub(repo, entry, oauth)],
    ['hosted copy check', () => hostedEpubExists(repo, entry, oauth)],
    ['bulk personal state', () => fetchVersionedPersonalState(repo, oauth)],
    ['single personal record', () => fetchVersionedReadingProgress(repo, id, oauth)],
    ['personal write', () => writeRevisionedPersonal(repo, oauth, 'data/personal/collections.json', {}, null, x => x)],
    ['collections', () => fetchCloudCollections(repo, oauth)],
    ['upload', () => uploadPrivateDatasetFiles(repo, oauth, [], 'Fixture')],
    ['novel deletion', () => deleteCloudNovel({ id, title: 'Cloud Novel' })],
  ];
  it.each(calls)('reports a 401 from the %s request once, without retrying', async (_name, call) => {
    const request = stubReplies(reply(401, { error: 'fixture' }));
    await expect(call()).rejects.toBeInstanceOf(SessionExpiredError);
    expect(request).toHaveBeenCalledTimes(1);
    expect(isSessionExpired()).toBe(true);
  });

  it('does not hide an expiry found while checking for a moved novel', async () => {
    stubReplies(reply(404), reply(401));
    await expect(fetchCloudEpub(repo, entry, oauth)).rejects.toBeInstanceOf(SessionExpiredError);
  });

  it('keeps 403 and manual-token failures as permission problems', async () => {
    stubReplies(reply(403));
    await expect(fetchCloudCatalog(repo, oauth)).rejects.toThrow('repository permissions');
    stubReplies(reply(200, { private: true }), reply(401));
    await expect(fetchCloudCatalog(repo, manual)).rejects.toThrow('repository permissions');
    expect(isSessionExpired()).toBe(false);
  });

  it('clears only after a private request succeeds', async () => {
    markSessionExpired();
    stubReplies(reply(403), reply(200, { version: 1, books: [] }));
    await expect(fetchCloudCatalog(repo, oauth)).rejects.toThrow();
    expect(isSessionExpired()).toBe(true);
    await fetchCloudCatalog(repo, oauth);
    expect(isSessionExpired()).toBe(false);
  });

  it('clears when the session check reconnects, and leaves first-visit 401s to the entry screen', async () => {
    vi.stubGlobal('navigator', { onLine: true });
    stubReplies(reply(401), reply(200, { connected: true, repo }));
    await expect(discoverHostedOAuthSession(true)).resolves.toBeNull();
    expect(isSessionExpired()).toBe(false);
    markSessionExpired();
    await expect(discoverHostedOAuthSession(true)).resolves.not.toBeNull();
    expect(isSessionExpired()).toBe(false);
  });

  it('notifies subscribers only when the state changes', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeSessionExpiry(listener);
    markSessionExpired(); markSessionExpired(); markSessionActive();
    expect(listener).toHaveBeenCalledTimes(2);
    unsubscribe();
    markSessionExpired();
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('gives synchronisation a clear, privacy-safe reason', () => {
    expect(safePersonalSyncFailure(new SessionExpiredError())).toBe('sign-in expired');
  });
});
