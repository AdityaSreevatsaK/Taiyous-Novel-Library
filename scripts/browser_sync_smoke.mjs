// Browser-level regression: two isolated devices against a deterministic,
// disposable private-dataset simulator. No HF credentials, remote files,
// destructive operations or production deployment are involved.
import { chromium } from 'playwright';

const base = process.env.SMOKE_URL || 'http://127.0.0.1:4173';
const id = 'aaaaaaaaaaaaaaaaaaaaaaaa';
const rev = (digit) => digit.repeat(64);
const progressPath = 'data/personal/progress/' + id + '.json';
const reviewPath = 'data/personal/reviews/' + id + '.json';
const collectionsPath = 'data/personal/collections.json';
const localCollection = {
  id: 'collection_local1', name: 'Local series',
  bookIds: [id], updatedAt: 700_000,
};
const remoteCollection = {
  id: 'collection_cloud1', name: 'Cloud series',
  bookIds: [id], updatedAt: 1_300_000,
};
const progress = (position, updatedAt) => ({
  version: 1, bookId: id, progress: position,
  currentChapter: 'Chapter ' + position, currentChapterNumber: position,
  currentChapterIndex: position - 1, lastCfi: null,
  lastOpenedAt: updatedAt, updatedAt,
});
const review = (rating, comments, updatedAt) => ({
  version: 1, bookId: id, rating, comments,
  shelfStatus: 'trying', updatedAt,
});
const book = {
  id, title: 'Sync Regression Novel', author: 'Test Author',
  originalFileName: 'fixture.epub', importedAt: 1,
  progress: 0, size: 100, metadataScanned: true,
};
// Exercise a realistic 352-novel catalogue with no sidecars for 351 titles.
// A bad per-ID design would generate >700 useless 404s during initial refresh.
const absentBooks = Array.from({ length: 351 }, (_, index) => {
  const nextId = (index + 1).toString(16).padStart(24, '0');
  return {
    id: nextId,
    metadata: { ...book, id: nextId, title: 'Catalogue fixture ' + (index + 1) },
    epubPath: 'data/novels/' + nextId + '/source.epub',
  };
});
const catalog = { version: 1, books: [{
  id, metadata: book, epubPath: 'data/novels/' + id + '/source.epub',
}, ...absentBooks] };
const cloud = new Map([
  [progressPath, { value: progress(20, 1_300_000), revision: rev('b') }],
  [reviewPath, { value: review(6, 'Cloud notes with complete text', 1_300_000), revision: rev('b') }],
  [collectionsPath, { value: {version: 1, collections: [remoteCollection]}, revision: rev('b') }],
]);
const writes = [];
let bulkReads = 0;
let individualGets = 0;
let revisionIndex = 13;
const json = (value) => JSON.stringify(value);
let connectedA = false;
let failCollectionWrites = false;

async function attachMock(context, connected = () => true, bulkMode = () => 'materialised') {
  await context.route('**/api/library?**', async route => {
    const request = route.request();
    const url = new URL(request.url());
    const action = url.searchParams.get('action');
    const path = url.searchParams.get('path');
    const answer = (status, value) => route.fulfill({
      status, contentType: 'application/json',
      headers: {'cache-control': 'no-store'}, body: json(value),
    });
    if (action === 'session') {
      return answer(200, connected()
        ? { connected: true, repo: 'AdityaSreevatsaK/Taiyous-Novels', username: 'Regression' }
        : { connected: false });
    }
    if (action === 'info') return answer(200, {private: true});
    if (action === 'file' && path === 'data/library.json') return answer(200, catalog);
    if (action === 'personal-bulk') {
      if (request.method() !== 'GET') {
        throw new Error('The bulk fixture is already materialised; bootstrap is unexpected');
      }
      bulkReads++;
      if (bulkMode() === 'failure') return answer(502, {error: 'Synthetic bulk read failure'});
      if (bulkMode() === 'legacy') {
        if (url.searchParams.get('mode') !== 'bounded-v1') throw new Error('Legacy reads must use the bounded protocol');
        const revision = 'd'.repeat(40);
        if (url.searchParams.get('knownRevision') === revision) {
          return answer(200, {version:1, mode:'unchanged-v1', revision});
        }
        if (!url.searchParams.has('revision')) return answer(200, {
          version: 1, mode: 'legacy-batches-v1', materialised: false, revision,
          paths: [...cloud.keys()], batchSize: 10, reviewDomainsSupported: true,
        });
        const paths = url.searchParams.getAll('path');
        if (url.searchParams.get('revision') !== revision || !paths.length ||
            paths.length > 10 || paths.some(path => !cloud.has(path))) {
          throw new Error('Invalid pinned legacy batch');
        }
        return answer(200, {version: 1, materialised: false, revision,
          records: Object.fromEntries(paths.map(path => [path, cloud.get(path)]))});
      }
      return answer(200, { version: 1, materialised: true,
        records: Object.fromEntries(cloud) });
    }
    if (action === 'personal') {
      if (request.method() === 'GET') {
        individualGets++;
        return answer(200, cloud.get(path) ?? { value: null, revision: null });
      }
      if (request.method() === 'PATCH') {
        const body = request.postDataJSON();
        if (failCollectionWrites && body.path === collectionsPath) return answer(502, {
          code: 'HF_WRITE_UNCONFIRMED', error: 'Hugging Face could not confirm the cloud write. Retry sync later; local changes were retained',
        });
        if (!cloud.has(body.path)) return answer(409, { conflict: true, revision: null, value: null });
        const previous = cloud.get(body.path);
        if (body.baseRevision !== previous.revision) return answer(409, {
          conflict: true, revision: previous.revision, value: previous.value,
          error: 'Another device changed this record',
        });
        // Deliberately make annotation writes asynchronous. The local UI may
        // render a saved synopsis before the server has committed it.
        if (body.path === reviewPath && body.value.userDescription === 'Synthetic synced synopsis') {
          await new Promise(resolve => setTimeout(resolve, 350));
          const latest = cloud.get(body.path);
          if (latest.revision !== body.baseRevision) return answer(409, {
            conflict: true, revision: latest.revision, value: latest.value,
            error: 'Another device changed this record',
          });
        }
        const next = { value: body.value, revision: revisionIndex.toString(16).padStart(64, '0') };
        revisionIndex += 1;
        cloud.set(body.path, next);
        writes.push({ path: body.path, value: body.value, baseRevision: body.baseRevision });
        return answer(200, { saved: true, ...next });
      }
    }
    // Tests must never write novel files or invoke privileged deletion.
    if (action === 'upload' || action === 'delete-novel') {
      throw new Error('Unexpected destructive write attempted by browser regression');
    }
    return answer(404, {error: 'Unsupported mocked endpoint: ' + action});
  });
  await context.route('**/api/owner?**', route => route.fulfill({
    status: 200, contentType: 'application/json',
    body: json({configured: false, unlocked: false, expiresAt: null}),
  }));
}

async function readBook(page) {
  return page.evaluate(async (targetId) => {
    const request = indexedDB.open('folio-personal-library-v1', 3);
    const db = await new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const tx = db.transaction('books', 'readonly');
    const result = await new Promise((resolve, reject) => {
      const get = tx.objectStore('books').get(targetId);
      get.onsuccess = () => resolve(get.result);
      get.onerror = () => reject(get.error);
    });
    db.close();
    return result;
  }, id);
}

async function seedDeviceA(page) {
  await page.evaluate(({id, localCollection, localBook}) => {
    localStorage.setItem('taiyou.personal-collections.v1',
      JSON.stringify({version: 1, collections: [localCollection]}));
    localStorage.setItem('taiyou.personal-collections-pending.v1', 'yes');
    localStorage.setItem('taiyou.collections-cloud-revision.v2', JSON.stringify('a'.repeat(64)));
    return new Promise((resolve, reject) => {
      const request = indexedDB.open('folio-personal-library-v1', 3);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains('books')) db.createObjectStore('books', {keyPath: 'id'});
        if (!db.objectStoreNames.contains('files')) db.createObjectStore('files', {keyPath: 'id'});
        if (!db.objectStoreNames.contains('covers')) db.createObjectStore('covers', {keyPath: 'id'});
      };
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        const transaction = db.transaction('books', 'readwrite');
        transaction.objectStore('books').put({...localBook, id});
        transaction.oncomplete = () => { db.close(); resolve(); };
        transaction.onerror = () => reject(transaction.error);
      };
    });
  }, {
    id, localCollection,
    localBook: { ...book, cloud: true,
      progress: 80, currentChapter: 'Chapter 80', currentChapterNumber: 80,
      currentChapterIndex: 79, progressUpdatedAt: 700_000, pendingProgressSync: true,
      progressCloudRevision: rev('a'),
      personalRating: 9, personalReview: 'Device A unsynced notes',
      personalReviewUpdatedAt: 700_000, pendingReviewSync: true,
      reviewCloudRevision: rev('a'), shelfStatus: 'trying' },
  });
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function waitForPersistedBook(page, predicate, message) {
  for (let attempt = 0; attempt < 100; attempt++) {
    const record = await readBook(page);
    if (record && predicate(record)) return record;
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  const feedback = await page.locator('.details-feedback').allInnerTexts();
  throw new Error(message + '; UI feedback: ' + JSON.stringify(feedback));
}

const browser = await chromium.launch({headless: true});
try {
  // Fresh origin: legacy sidecars read successfully even when bootstrap writes
  // would fail. A genuine failed GET gets two bounded attempts, then pauses.
  const incident = await browser.newContext({viewport: {width: 390, height: 844}});
  let mode = 'legacy';
  await attachMock(incident, () => true, () => mode);
  const incidentPage = await incident.newPage();
  const incidentRequests = [];
  incidentPage.on('request', request => {
    if (request.url().includes('action=personal-bulk')) incidentRequests.push(request.method());
  });
  await incidentPage.goto(base, {waitUntil:'domcontentloaded'});
  const recovered = await waitForPersistedBook(incidentPage, record =>
    record.progress === 20 && record.personalRating === 6, 'Fresh browser failed to recover legacy personal records');
  assert(recovered.personalReview === 'Cloud notes with complete text' && recovered.shelfStatus === 'trying',
    'Legacy review or shelf lost');
  await incidentPage.waitForFunction(() =>
    JSON.parse(localStorage.getItem('taiyou.personal-collections.v1') || '{}').collections?.[0]?.name === 'Cloud series');
  assert(incidentRequests.length === 2 && incidentRequests.every(method => method === 'GET') && writes.length === 0,
    'Reading legacy personal state must not bootstrap or write');
  // Rapid foreground events must not launch a second complete refresh.
  await incidentPage.waitForTimeout(5100);
  await incidentPage.evaluate(() => {
    window.dispatchEvent(new Event('focus'));
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await incidentPage.waitForTimeout(500);
  assert(incidentRequests.length === 2, 'Quick foreground return triggered unnecessary bulk sync');
  await incidentPage.getByRole('button', {name:/Cloud settings, connected/}).click();
  await incidentPage.getByRole('button', {name:'Refresh cloud', exact:true}).click();
  await incidentPage.waitForFunction(() =>
    document.querySelector('.cloud-sync-message')?.textContent.includes('hosted'));
  assert(incidentRequests.length === 3 && writes.length === 0, 'Unchanged snapshot must use one revision check');
  mode = 'failure';
  await incidentPage.getByRole('button', {name:'Refresh cloud', exact:true}).click();
  await incidentPage.getByText(/Automatic refresh paused/).first().waitFor({timeout:15000});
  assert(incidentRequests.length === 5 && incidentRequests.every(method => method === 'GET'),
    'Expected exactly two failed GET attempts after initial and unchanged refresh');
  await incidentPage.waitForTimeout(5100);
  await incidentPage.evaluate(() => {
    window.dispatchEvent(new Event('focus'));
    document.dispatchEvent(new Event('visibilitychange'));
    window.dispatchEvent(new Event('online'));
  });
  await incidentPage.waitForTimeout(1200);
  assert(incidentRequests.length === 5, 'Automatic refresh retried after failure: ' + JSON.stringify(incidentRequests));
  assert((await incidentPage.locator('.cloud-sync-warning').innerText()).includes('Automatic refresh paused'),
    'Session rediscovery cleared the failure warning');
  assert((await readBook(incidentPage)).progress === 20, 'Failed refresh erased saved reading progress');
  mode = 'legacy';
  await incidentPage.getByRole('button', {name:'Refresh cloud', exact:true}).click();
  await incidentPage.waitForFunction(() =>
    !document.querySelector('.cloud-sync-warning') && document.querySelector('.cloud-sync-message')?.textContent.includes('hosted'));
  assert(incidentRequests.length === 6 && writes.length === 0, 'Manual recovery must reuse only a verified unchanged snapshot');
  await incident.close();
  bulkReads = 0;
  individualGets = 0;

  const first = await browser.newContext({viewport: {width: 1366, height: 768}});
  await attachMock(first, () => connectedA);
  const pageA = await first.newPage();
  const errors = [];
  pageA.on('pageerror', error => errors.push('device A: ' + error.message));
  await pageA.goto(base, {waitUntil: 'domcontentloaded'});
  await pageA.locator('.app-shell').waitFor();
  await seedDeviceA(pageA);
  connectedA = true;
  await pageA.reload({waitUntil: 'domcontentloaded'});
  await pageA.getByRole('button', {name: /Cloud settings, connected/}).click();
  await pageA.waitForFunction(() =>
    document.querySelectorAll('.sync-conflict-item').length === 3, null, {timeout: 25000});
  assert(bulkReads === 1 && individualGets === 0,
    'Catalogue refresh must use exactly one bulk personal read, not per-novel GETs: ' +
      JSON.stringify({bulkReads, individualGets}));
  const localBefore = await readBook(pageA);
  assert(localBefore.progress === 80, 'Offline reading position was lost on first cloud refresh');
  assert(localBefore.personalReview === 'Device A unsynced notes',
    'Offline review was lost on first cloud refresh');

  const progressRow = pageA.locator('.sync-conflict-item').filter({hasText: 'Reading position: Sync Regression Novel'});
  const reviewRow = pageA.locator('.sync-conflict-item').filter({hasText: 'Personal annotations or Trying shelf'});
  const collectionRow = pageA.locator('.sync-conflict-item').filter({hasText: 'Reading collections'});
  assert(await progressRow.count() === 1, 'Missing reading progress conflict');
  assert(await reviewRow.count() === 1, 'Missing personal review conflict');
  assert(await collectionRow.count() === 1, 'Missing collections conflict');
  await reviewRow.locator('summary').click();
  assert((await reviewRow.innerText()).includes('Device A unsynced notes'),
    'Review comparison omitted the complete local note');
  assert((await reviewRow.innerText()).includes('Cloud notes with complete text'),
    'Review comparison omitted the cloud note');

  // Simulate device C writing after device A had seen revision B.
  cloud.set(progressPath, {value: progress(30, 1_200_000), revision: rev('c')});
  // Owner-approved app dialogs replace native browser confirm prompts.
  await progressRow.getByRole('button', {name: 'Keep this device’s copy'}).click();
  await pageA.getByRole('dialog', {name: 'Resolve private sync conflict?'}).getByRole('button', {name: 'Use device copy'}).click();
  try {
    await pageA.waitForFunction(() => [...document.querySelectorAll('.sync-conflict-item')]
      .some(item => item.textContent.includes('cloud: 30%')), null, {timeout: 12000});
  } catch {
    const rows = await pageA.locator('.sync-conflict-item').allInnerTexts();
    const currentBook = await readBook(pageA);
    const banner = await pageA.locator('.alert.error-alert, .cloud-sync-warning').allInnerTexts();
    throw new Error('Unseen third-device update did not appear after conflict decision: ' +
      JSON.stringify({rows, progress:currentBook?.progress, cloud:cloud.get(progressPath),
        writes, banner, errors}).slice(0, 3500));
  }
  assert(writes.filter(w => w.path === progressPath).length === 0,
    'Keeping device position silently overwrote an unseen third-device edit');
  assert((await readBook(pageA)).progress === 80,
    'Third-device conflict unexpectedly discarded the local position');

  // Reviewing the newly displayed revision now authorises a protected write.
  await progressRow.getByRole('button', {name: 'Keep this device’s copy'}).click();
  await pageA.getByRole('dialog', {name: 'Resolve private sync conflict?'}).getByRole('button', {name: 'Use device copy'}).click();
  await pageA.waitForFunction(() => document.querySelectorAll('.sync-conflict-item').length === 2,
    null, {timeout: 15000});
  assert(cloud.get(progressPath).value.progress === 80,
    'Explicitly retaining device progress failed to write the approved revision');
  assert(writes.filter(w => w.path === progressPath).length === 1,
    'Progress resolution wrote more than one record');

  // User chooses cloud notes, which must not write or touch reading progress.
  await reviewRow.getByRole('button', {name: 'Use latest cloud copy'}).click();
  await pageA.getByRole('dialog', {name: 'Resolve private sync conflict?'}).getByRole('button', {name: 'Use cloud copy'}).click();
  await pageA.waitForFunction(() => document.querySelectorAll('.sync-conflict-item').length === 1,
    null, {timeout: 15000});
  assert((await readBook(pageA)).personalRating === 6, 'Choosing cloud notes did not restore rating');
  assert(cloud.get(progressPath).value.progress === 80, 'Review resolution rewrote the reading position');
  assert(writes.filter(w => w.path === reviewPath).length === 0,
    'Adopting cloud notes unexpectedly uploaded a review');

  // Collections must preserve all names/memberships and apply only chosen data.
  await collectionRow.locator('summary').click();
  assert((await collectionRow.innerText()).includes('Local series'), 'Local collection is not visible');
  assert((await collectionRow.innerText()).includes('Cloud series'), 'Cloud collection is not visible');
  await collectionRow.getByRole('button', {name: 'Keep this device’s copy'}).click();
  await pageA.getByRole('dialog', {name: 'Resolve private sync conflict?'}).getByRole('button', {name: 'Use device copy'}).click();
  await pageA.waitForFunction(() => document.querySelectorAll('.sync-conflict-item').length === 0,
    null, {timeout: 15000});
  assert(cloud.get(collectionsPath).value.collections[0].name === 'Local series',
    'Chosen collection membership was not published');
  assert(writes.length === 2,
    'Expected only the explicitly approved progress and collection writes');

  // A completely separate browser must recover the now-synced data.
  const second = await browser.newContext({viewport: {width: 390, height: 844}});
  await attachMock(second);
  const pageB = await second.newPage();
  pageB.on('pageerror', error => errors.push('device B: ' + error.message));
  await pageB.goto(base, {waitUntil: 'domcontentloaded'});
  // Wait for the new browser's actual IndexedDB record. A Promise returned
  // from Playwright waitForFunction is not a reliable asynchronous poll.
  await pageB.locator('.app-shell').waitFor({ state: 'visible', timeout: 25000 });
  let persisted;
  for (let attempt = 0; attempt < 100; attempt++) {
    persisted = await readBook(pageB);
    if (persisted?.progress === 80 && persisted.personalRating === 6) break;
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  assert(persisted !== undefined, 'Second device never saved its hosted library record');
  assert(persisted.progress === 80 && persisted.personalRating === 6,
    'Second device did not load the chosen progress and review');
  assert(persisted.shelfStatus === 'trying', 'Trying shelf status was not synchronised');
  // Reproduce the owner-reported desktop/mobile discrepancy using actual
  // tag and synopsis controls, not a direct edit to the browser database.
  const detailsUrl = base + '/novels/sync-regression-novel';
  await pageA.goto(detailsUrl, {waitUntil: 'domcontentloaded'});
  await pageA.getByRole('heading', {name: book.title, exact: true}).waitFor({timeout: 25000});
  await pageA.getByRole('button',{name:/Cloud settings, connected/}).click();
  await pageA.getByRole('heading',{name:'Cloud library settings'}).waitFor();
  await pageA.getByRole('button',{name:'Refresh cloud',exact:true}).waitFor();
  await pageA.keyboard.press('Escape');
  await pageA.getByRole('heading',{name:'Cloud library settings'}).waitFor({state:'detached'});
  await pageA.getByRole('textbox', {name: 'New personal tag'}).fill('Cheats');
  await pageA.getByRole('button', {name: 'Add tag', exact: true}).click();
  await pageA.getByRole('button', {name: 'Review & save tags'}).click();
  await pageA.getByRole('dialog', {name: 'Save tag additions?'}).getByRole('button', {name: 'Save tags'}).click();
  await pageA.getByText('Tag changes saved.', {exact: true}).waitFor({timeout: 25000});
  await waitForPersistedBook(pageA, record =>
    record.personalTags?.includes('Cheats') && record.pendingReviewSync === false &&
    record.reviewCloudRevision === cloud.get(reviewPath).revision, 'Desktop tag sync was not acknowledged');
  assert(cloud.get(reviewPath).value.personalTags?.includes('Cheats'), 'Desktop tag never reached cloud notes');
  assert(cloud.get(reviewPath).value.rating === 6, 'Tag edit overwrote the existing rating');

  await pageA.getByRole('button', {name: 'Edit summary'}).click();
  await pageA.locator('#summary-editor').fill('Synthetic synced synopsis');
  await pageA.getByRole('button', {name: 'Save summary'}).click();
  await pageA.getByRole('dialog', {name: 'Save revised synopsis?'}).getByRole('button', {name: 'Save synopsis'}).click();
  await pageA.getByText('Summary saved. Private cloud sync follows when connected.', {exact: true}).waitFor({timeout: 25000});
  await waitForPersistedBook(pageA, record =>
    record.userDescription === 'Synthetic synced synopsis' && record.pendingReviewSync === false &&
    record.reviewCloudRevision === cloud.get(reviewPath).revision, 'Desktop synopsis sync was not acknowledged');
  await pageA.getByText('Synthetic synced synopsis', {exact: true}).waitFor({timeout: 25000});
  assert(cloud.get(reviewPath).value.userDescription === 'Synthetic synced synopsis', 'Desktop synopsis never reached cloud notes');
  assert(cloud.get(reviewPath).value.personalTags.includes('Cheats'), 'Synopsis edit removed the existing tag');

  // A position in chapter two of a long novel can still round to zero percent.
  cloud.set(progressPath, {value: {...progress(0, 1_400_000), currentChapter: 'Chapter 2',
    currentChapterIndex: 1, currentChapterNumber: 2}, revision: rev('f')});
  await pageB.goto(detailsUrl, {waitUntil: 'domcontentloaded'});
  await pageB.locator('.details-hero-tags').getByRole('button', {name: 'Browse novels tagged Cheats'}).waitFor({timeout: 25000});
  await pageB.getByText('Synthetic synced synopsis', {exact: true}).waitFor({timeout: 25000});
  await pageB.getByRole('link', {name: 'Continue reading'}).waitFor({timeout: 25000});
  const mobile = await waitForPersistedBook(pageB, record =>
    record.personalTags?.includes('Cheats') && record.userDescription === 'Synthetic synced synopsis' &&
    record.reviewCloudRevision === cloud.get(reviewPath).revision && record.pendingReviewSync === false &&
    record.currentChapterNumber === 2 && record.progress === 0 &&
    record.progressCloudRevision === cloud.get(progressPath).revision,
    'Mobile did not persist the current cloud annotations and chapter-two position');
  assert(mobile.personalRating === 6, 'Mobile did not preserve the synced rating');

  // A recoverable write warning may disappear, but the durable edit and
  // pending indicator must remain until actual cloud acknowledgement.
  await pageB.goto(base + '/library', {waitUntil:'domcontentloaded'});
  await pageB.locator('.app-shell').waitFor();
  failCollectionWrites = true;
  async function createPendingCollection(name) {
    const menu = pageB.locator('.top-nav-menu[aria-label="Novel collections"]');
    if (!await menu.evaluate(el => el.open)) await menu.locator('summary').click();
    await pageB.getByRole('button',{name:'Create collection',exact:true}).click();
    await pageB.getByRole('textbox',{name:'Collection name',exact:true}).fill(name);
    await pageB.getByRole('button',{name:'Save new collection',exact:true}).click();
    const banner = pageB.locator('.error-alert').filter({hasText:'Collections saved on this device, but cloud sync failed'});
    await banner.waitFor();
    // Finish the collection form interaction and close the navigation menu
    // before clicking the warning behind it. On mobile the open dropdown
    // covers the banner's dismiss control.
    await menu.locator('.top-nav-collection-form').waitFor({state:'detached'});
    if (await menu.evaluate(el => el.open)) await menu.locator('summary').click();
    assert(!await menu.evaluate(el => el.open), 'Collection menu still covers warning');
    return banner;
  }
  async function assertPendingCollection(name) {
    const saved = await pageB.evaluate(name => ({
      exists: JSON.parse(localStorage.getItem('taiyou.personal-collections.v1') || '{}').collections?.some(c=>c.name===name),
      pending: localStorage.getItem('taiyou.personal-collections-pending.v1') === 'yes',
    }),name);
    assert(saved.exists && saved.pending, 'Dismissing collection warning lost pending edit');
    assert(!cloud.get(collectionsPath).value.collections.some(c=>c.name===name), 'Failed write unexpectedly reached cloud');
  }
  const banner = await createPendingCollection('Dismissal fixture');
  await banner.getByRole('button',{name:'Dismiss error notification'}).click();
  await banner.waitFor({state:'detached'});
  await assertPendingCollection('Dismissal fixture');
  const expiring = await createPendingCollection('Expiry fixture');
  await expiring.waitFor({state:'detached',timeout:12000});
  await assertPendingCollection('Expiry fixture');
  failCollectionWrites = false;
  assert(errors.length === 0, 'Browser console exceptions: ' + errors.join(' | '));
  console.log('Two-browser revision sync passed: 3 conflicts, third-device race, selective resolution, private data recovery, desktop-to-mobile tags and synopsis, zero-percent resume');
} finally {
  await browser.close();
}
