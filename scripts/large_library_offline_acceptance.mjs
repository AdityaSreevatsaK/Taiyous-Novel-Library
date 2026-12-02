/**
 * Synthetic 320-book Chromium mobile/offline scale acceptance against the
 * compiled Novel Library. No real novels, credentials or HF dataset access.
 * Run with Vite preview already listening at SMOKE_URL or port 4173.
 */
import { chromium } from 'playwright';
import JSZip from 'jszip';

const origin = process.env.SMOKE_URL || 'http://127.0.0.1:4173';
const COUNT = 320;
const SAVED = 24;
const idAt = i => i.toString(16).padStart(24, '0');

async function testEpub() {
  const zip = new JSZip();
  zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' });
  zip.file('META-INF/container.xml',
    '<?xml version="1.0" encoding="UTF-8"?>' +
    '<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">' +
    '<rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>' +
    '</rootfiles></container>');
  zip.file('OEBPS/content.opf',
    '<?xml version="1.0" encoding="UTF-8"?>' +
    '<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid">' +
    '<metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="uid">' +
    'urn:taiyou:synthetic:scale</dc:identifier><dc:title>Original Scale Fixture</dc:title>' +
    '<dc:language>en</dc:language></metadata>' +
    '<manifest><item id="chapter" href="chapter.xhtml" media-type="application/xhtml+xml"/>' +
    '</manifest><spine><itemref idref="chapter"/></spine></package>');
  zip.file('OEBPS/chapter.xhtml',
    '<?xml version="1.0" encoding="UTF-8"?>' +
    '<html xmlns="http://www.w3.org/1999/xhtml"><head><title>Chapter One</title></head>' +
    '<body><h2>Original Synthetic Chapter One</h2>' +
    '<p>This text is invented solely for offline regression testing.</p></body></html>');
  return Array.from(await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' }));
}

async function inspectStorage(page) {
  return page.evaluate(async () => {
    const request = indexedDB.open('folio-personal-library-v1', 3);
    const db = await new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const tx = db.transaction(['books', 'files'], 'readonly');
    const books = await new Promise((resolve, reject) => {
      const op = tx.objectStore('books').getAll();
      op.onsuccess = () => resolve(op.result);
      op.onerror = () => reject(op.error);
    });
    const fileKeys = await new Promise((resolve, reject) => {
      const op = tx.objectStore('files').getAllKeys();
      op.onsuccess = () => resolve(op.result);
      op.onerror = () => reject(op.error);
    });
    db.close();
    return {
      count: books.length,
      cachedCount: fileKeys.length,
      pending: books.filter(b => b.pendingProgressSync).length,
      changed: books.filter(b => b.userDescription === 'Edited offline in bulk').length,
      unique: new Set(books.map(b => b.id)).size,
    };
  });
}

const browser = await chromium.launch({ headless: true });
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await context.route('**/api/library?**', route => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ connected: false }),
  }));
  await context.route('**/api/owner?**', route => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ configured: false, unlocked: false, expiresAt: null }),
  }));
  // Network images have no role in the large local-library/offline contract.
  await context.route('https://images.unsplash.com/**', route => route.abort());

  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(origin + '/library', { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.locator('.app-shell').waitFor({ timeout: 15000 });

  // Verify actual first-load installation before forcing the seeded reload.
  try {
    await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller), undefined, {timeout:30000});
  } catch (error) {
    const state = await page.evaluate(async () => {
      const registrations = await navigator.serviceWorker.getRegistrations();
      return {controller: Boolean(navigator.serviceWorker.controller), registrations:registrations.map(r=>({
        installing:r.installing?.state,waiting:r.waiting?.state,active:r.active?.state,
      })),cacheNames:await caches.keys()};
    });
    console.error('OFFLINE_REGISTRATION_DIAGNOSTIC',JSON.stringify(state));
    throw error;
  }
  const epub = await testEpub();
  await page.evaluate(async ({ count, saved, bytes }) => {
    const request = indexedDB.open('folio-personal-library-v1', 3);
    const db = await new Promise((resolve, reject) => {
      request.onupgradeneeded = () => {
        const d = request.result;
        for (const name of ['books', 'files', 'covers', 'archivedBooks']) {
          if (!d.objectStoreNames.contains(name)) d.createObjectStore(name, { keyPath: 'id' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const tx = db.transaction(['books', 'files'], 'readwrite');
    const books = tx.objectStore('books');
    const files = tx.objectStore('files');
    const source = new Blob([new Uint8Array(bytes)], { type: 'application/epub+zip' });
    for (let index = 0; index < count; index++) {
      const id = index.toString(16).padStart(24, '0');
      books.put({
        id, title: 'Synthetic Scale Novel ' + String(index).padStart(4, '0'),
        author: 'Synthetic Test Author',
        originalFileName: 'synthetic-scale.epub',
        importedAt: 1000 + index, size: source.size, metadataScanned: true,
        progress: index % 72, progressUpdatedAt: 1000 + index,
        pendingProgressSync: index % 7 === 0, personalReview: 'Synthetic private note',
        personalTags: ['Synthetic'], userDescription: 'Original note',
      });
      if (index < saved) files.put({ id, epub: source });
    }
    await new Promise((resolve, reject) => {
      tx.oncomplete = resolve; tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
    db.close();
  }, { count: COUNT, saved: SAVED, bytes: epub });

  await page.reload({ waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.locator('.app-shell').waitFor({ timeout: 15000 });
  await page.locator('.book-grid .book-tile').first().waitFor({ timeout: 15000 });
  let state = await inspectStorage(page);
  if (state.count !== COUNT || state.cachedCount !== SAVED || state.unique !== COUNT ||
      state.pending < 40) {
    throw Error('Synthetic precondition failed: ' + JSON.stringify(state));
  }
  // A large metadata-only edit must not alter cached EPUB bytes or drop notes.
  await page.evaluate(async count => {
    const request = indexedDB.open('folio-personal-library-v1', 3);
    const db = await new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const tx = db.transaction('books', 'readwrite');
    const store = tx.objectStore('books');
    for (let index = 0; index < count; index++) {
      const id = index.toString(16).padStart(24, '0');
      const old = await new Promise((resolve, reject) => {
        const op = store.get(id);
        op.onsuccess = () => resolve(op.result);
        op.onerror = () => reject(op.error);
      });
      if (!old) throw Error('Lost synthetic book ' + index);
      store.put({ ...old, userDescription: 'Edited offline in bulk' });
    }
    await new Promise((resolve, reject) => {
      tx.oncomplete = resolve; tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
    db.close();
  }, COUNT);
  state = await inspectStorage(page);
  if (state.changed !== COUNT || state.cachedCount !== SAVED || state.pending < 40) {
    throw Error('Bulk offline metadata corrupted cached EPUBs or pending edits: ' + JSON.stringify(state));
  }

  await page.evaluate(() => {
    if (!('serviceWorker' in navigator)) throw Error('No service worker');
  });
  // Observable controller state avoids missing the activation transition.
  // The fresh offline page below still verifies actual cached navigation.
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller), undefined, { timeout: 15000 });
  await page.close();
  await context.setOffline(true);
  try {
    const cold = await context.newPage();
    const loaded = await cold.goto(origin + '/offline', { waitUntil: 'domcontentloaded', timeout: 20000 });
    if (!loaded?.ok()) throw Error('No offline PWA cold launch: ' + loaded?.status());
    await cold.locator('.app-shell').waitFor({ timeout: 15000 });
    const offline = await inspectStorage(cold);
    if (offline.count !== COUNT || offline.cachedCount !== SAVED || offline.changed !== COUNT ||
        offline.pending < 40) {
      throw Error('Offline cold start lost private local data: ' + JSON.stringify(offline));
    }
    await cold.getByRole('link', { name: 'View details for Synthetic Scale Novel 0000' })
      .first().click({ timeout: 15000 });
    await cold.getByRole('link', { name: /^(Start|Continue) reading$/ })
      .click({ timeout: 15000 });
    await cold.locator('.reader-page iframe').first().waitFor({ timeout: 20000 });
    await cold.close();
  } finally {
    await context.setOffline(false);
  }
  if (errors.length) throw Error('Browser errors: ' + errors.join(' | '));
  await context.close();
  console.log('PASS: 320-book mobile viewport, 24 cached EPUBs, metadata/pending-edit retention');
  console.log('PASS: fresh offline PWA launch and synthetic cached EPUB reading without a network');
  console.log('BOUNDARY: emulated Chromium, not real physical Android/iOS acceptance');
} finally {
  await browser.close();
}
