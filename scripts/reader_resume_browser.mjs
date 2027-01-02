// Saved-position resume, reconnecting after an offline start, and chapter
// navigation, using the compiled app on the production origin. Every request is
// intercepted; the EPUBs are synthetic.
import { chromium } from 'playwright';
import JSZip from 'jszip';

const origin = 'https://taiyous-novel-library.pages.dev';
const base = process.env.SMOKE_URL || 'http://127.0.0.1:4173';
const assert = (condition, message) => { if (!condition) throw new Error(message); };
const prose = (name, count) => Array.from({ length: count }, (_, index) =>
  `<p>${name} paragraph ${index + 1}. ${'Synthetic reading text for position checks. '.repeat(8)}</p>`).join('');

async function makeEpub(title, files, toc, spine = Object.keys(files)) {
  const zip = new JSZip();
  zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' });
  zip.file('META-INF/container.xml', '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>');
  const names = Object.keys(files);
  zip.file('OEBPS/content.opf', `<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="uid">urn:taiyou:${title}</dc:identifier><dc:title>${title}</dc:title><dc:language>en</dc:language></metadata><manifest>${names.map((name, index) => `<item id="f${index}" href="${name}" media-type="application/xhtml+xml"/>`).join('')}<item id="nav" href="nav/nav.xhtml" media-type="application/xhtml+xml" properties="nav"/></manifest><spine>${spine.map(name => `<itemref idref="f${names.indexOf(name)}"/>`).join('')}</spine></package>`);
  zip.file('OEBPS/nav/nav.xhtml', `<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><body><nav epub:type="toc"><ol>${toc.map(([label, href]) => `<li><a href="../${href}">${label}</a></li>`).join('')}</ol></nav></body></html>`);
  for (const [name, body] of Object.entries(files)) {
    zip.file('OEBPS/' + name, `<html xmlns="http://www.w3.org/1999/xhtml"><head><title>x</title></head><body>${body}</body></html>`);
  }
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}
const anchored = (id, label, count) => `<h2 id="${id}">${label}</h2>${prose(label, count)}`;
const novels = [
  { id: 'a'.repeat(24), title: 'Resume Fixture', chapters: 4, epub: await makeEpub('Resume Fixture',
    Object.fromEntries([1, 2, 3, 4].map(n => [`c${n}.xhtml`, `<h1>Chapter ${n}</h1>${prose('Chapter ' + n, 40)}`])),
    [1, 2, 3, 4].map(n => ['Chapter ' + n, `c${n}.xhtml`])) },
  { id: 'b'.repeat(24), title: 'Structure Fixture', chapters: 6, epub: await makeEpub('Structure Fixture', {
    'one/part.xhtml': `<h1>Chapter 1</h1>${prose('First half', 2)}`,
    'one/part-b.xhtml': prose('Unlisted continuation', 2),
    'two/part.xhtml': `<h1>Chapter 2</h1>${prose('Same file name', 2)}`,
    'shared.xhtml': anchored('c3', 'Chapter 3', 20) + anchored('c4', 'Chapter 4', 20) + anchored('c5', 'Chapter 5', 1) + anchored('c6', 'Chapter 6', 1),
    'afterword.xhtml': prose('Unlisted afterword', 1),
  }, [['Chapter 1', 'one/part.xhtml'], ['Chapter 2', 'two/part.xhtml'], ...[3, 4, 5, 6].map(n => ['Chapter ' + n, `shared.xhtml#c${n}`])]) },
];
const catalogue = { version: 1, books: novels.map(({ id, title, chapters, epub }) => ({ id, epubPath: `data/novels/${id}/source.epub`,
  metadata: { id, title, author: 'Synthetic Author', originalFileName: 'fixture.epub', importedAt: 1, progress: 0, size: epub.length, chapterCount: chapters, cloud: true } })) };

const browser = await chromium.launch({ headless: true });
async function device(viewport, server) {
  const context = await browser.newContext({ serviceWorkers: 'block', viewport });
  await context.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    const json = (status, value) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(value) });
    if (url.pathname === '/api/oauth/login') return route.fulfill({ status: 200, contentType: 'text/html', body: '<h1>Mock HF login</h1>' });
    if (url.pathname === '/api/library') {
      if (server.status !== 200) return json(server.status, { error: 'fixture' });
      const action = url.searchParams.get('action');
      const path = url.searchParams.get('path') || '';
      if (action === 'session') return json(200, { connected: true, repo: 'AdityaSreevatsaK/Taiyous-Novels' });
      if (action === 'personal-bulk') return json(200, { version: 1, materialised: true, records: server.records });
      if (action === 'personal' && route.request().method() === 'GET') return json(200, server.records[path] ?? { value: null, revision: null });
      if (action === 'personal') {
        const body = route.request().postDataJSON();
        server.writes.push(body);
        const record = { value: body.value, revision: server.writes.length.toString(16).padStart(64, '0') };
        server.records[body.path] = record;
        return json(200, { saved: true, ...record });
      }
      if (path === 'data/library.json') return json(200, catalogue);
      const novel = novels.find(item => path.includes(item.id) && path.endsWith('/source.epub'));
      if (novel) {
        server.downloads++;
        await server.hold;
        return route.fulfill({ status: 200, contentType: 'application/epub+zip', body: novel.epub });
      }
      return json(404, { error: 'fixture' });
    }
    if (url.pathname.startsWith('/api/')) return json(200, { configured: false, unlocked: false });
    const response = await fetch(base + url.pathname + url.search);
    const headers = Object.fromEntries(response.headers);
    delete headers['content-encoding']; delete headers['content-length'];
    return route.fulfill({ status: response.status, headers, body: Buffer.from(await response.arrayBuffer()) });
  });
  return { context, page: await context.newPage() };
}
// Full page loads would discard the page memory that these checks rely on.
const visit = (page, path) => page.evaluate(next => { history.pushState(null, '', next); dispatchEvent(new PopStateEvent('popstate')); }, path);
const newServer = () => ({ status: 200, records: {}, writes: [], downloads: 0, hold: undefined });
const shown = (page, text) => page.waitForFunction(value => document.querySelector('.reader-page iframe')
  ?.contentDocument?.body?.innerText?.includes(value), text, { timeout: 20000 });
const scrollTop = page => page.locator('.reader-page .epub-container').evaluate(node => node.scrollTop);
// EPUB.js ignores the first scroll event after it moves the page itself.
const scrollTo = async (page, top) => {
  for (const step of [top - 200, top - 100, top]) {
    await page.locator('.reader-page .epub-container').evaluate((node, value) => { node.scrollTop = value; }, step);
    await page.waitForTimeout(300);
  }
  await page.waitForTimeout(400);
};
const savedBook = (page, id) => page.evaluate(async key => {
  const db = await new Promise((resolve, reject) => {
    const request = indexedDB.open('folio-personal-library-v1');
    request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
  });
  const value = await new Promise(resolve => { const get = db.transaction('books').objectStore('books').get(key); get.onsuccess = () => resolve(get.result); });
  db.close();
  return value;
}, id);
const ready = page => page.waitForFunction(() => document.querySelector('.reader-footer-jump:not([disabled])'), null, { timeout: 20000 });

try {
  for (const viewport of [{ width: 1366, height: 768 }, { width: 390, height: 844 }]) {
    const size = `${viewport.width}x${viewport.height}`;
    const server = newServer();
    const { context, page } = await device(viewport, server);
    const [resume, structure] = novels;

    // Two taps during a slow download make one request; leaving withdraws the open.
    let release;
    server.hold = new Promise(resolve => { release = resolve; });
    await page.goto(origin + '/library');
    await page.locator('.app-shell').waitFor();
    await visit(page, '/novels/resume-fixture');
    const start = page.locator('.details-start');
    await start.click();
    await page.locator('.details-start[aria-disabled]').waitFor();
    await start.click({ force: true });
    await page.goBack();
    await page.locator('.app-shell').waitFor();
    release(); server.hold = undefined;
    await page.waitForTimeout(800);
    assert(new URL(page.url()).pathname === '/library' && !await page.locator('.reader-shell').count(), 'A withdrawn open still entered the reader');
    await page.goForward();
    await start.click();
    await shown(page, 'Chapter 1 paragraph 1.');
    assert(server.downloads === 1, `Expected one EPUB download, saw ${server.downloads}`);

    // A chapter link opens that chapter; reload, Back and leaving keep the exact place.
    await page.goto(origin + '/novels/resume-fixture/read/chapter-3');
    await shown(page, 'Chapter 3 paragraph 1.');
    await ready(page);
    await scrollTo(page, 1500);
    const place = await scrollTop(page);
    assert(place > 1000, 'The fixture chapter is too short to test a position');
    const near = async message => {
      await shown(page, 'Chapter 3 paragraph 1.');
      await ready(page);
      await page.waitForTimeout(700);
      const now = await scrollTop(page);
      assert(Math.abs(now - place) < 120, `${message}: expected ${place}, got ${now}`);
      assert((await savedBook(page, resume.id)).progress > 50, `${message}: saved progress was overwritten`);
    };
    await page.reload();
    await near('Reload lost the position');
    await page.goto(origin + '/library');
    await page.goBack();
    await near('Back lost the position');

    // Hiding the page or leaving the reader uploads a changed position, once.
    const uploads = async (action, expected, message) => {
      const before = server.writes.length;
      await action();
      await page.waitForTimeout(700);
      assert(server.writes.length - before === expected, `${message}: ${server.writes.length - before} uploads, expected ${expected}`);
    };
    const hide = () => page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
      document.dispatchEvent(new Event('visibilitychange'));
      delete document.visibilityState;
    });
    await scrollTo(page, 2200);
    await uploads(hide, 1, 'Hiding the page');
    await uploads(hide, 0, 'Hiding it again');
    await scrollTo(page, 2900);
    await uploads(async () => {
      await page.locator('.reader-novel-link').click();
      await page.locator('.details-shell').waitFor();
    }, 1, 'Leaving the reader');
    await page.goto(origin + '/novels/resume-fixture/read/chapter-3');
    await shown(page, 'Chapter 3 paragraph 1.');
    await ready(page);
    await page.waitForTimeout(700);
    assert(await scrollTop(page) < 50, 'A deliberately opened chapter link did not win');

    // Every file and every chapter sharing a file is reached once, both ways.
    await page.goto(origin + '/novels/structure-fixture/read/chapter-1');
    await shown(page, 'First half paragraph 1.');
    const label = async () => (await page.locator('.reader-footer-jump span').innerText()).split(' · ')[1];
    const turn = async name => { await ready(page); await page.getByRole('button', { name }).click(); await page.waitForTimeout(450); await ready(page); };
    const trail = [];
    for (let step = 0; step < 12 && await page.locator('.reader-chapter-next:not([disabled])').count(); step++) {
      await turn('Next chapter');
      const text = await page.locator('.reader-page iframe').evaluate(frame => frame.contentDocument.body.innerText.slice(0, 40).replace(/\s+/g, ' '));
      trail.push(`${await label()}|${text.slice(0, 21)}`);
    }
    assert(JSON.stringify(trail) === JSON.stringify(['Chapter 1|Unlisted continuation', 'Chapter 2|Chapter 2 Same file n',
      ...[3, 4, 5, 6].map(n => `Chapter ${n}|Chapter 3 Chapter 3 p`), 'Chapter 6|Unlisted afterword pa']), 'Unexpected reading order: ' + JSON.stringify(trail));
    const back = [];
    for (let step = 0; step < 12 && await page.locator('.reader-chapter-previous:not([disabled])').count(); step++) {
      await turn('Previous chapter');
      back.push(await label());
    }
    assert(back.join() === ['Chapter 6', 'Chapter 5', 'Chapter 4', 'Chapter 3', 'Chapter 2', 'Chapter 1', 'Chapter 1'].join(), 'Unexpected order backwards: ' + back);

    // Arrow keys work inside the book, and the chapter picker holds and returns focus.
    await page.locator('.reader-page iframe').contentFrame().locator('p').first().click();
    await page.keyboard.press('ArrowRight');
    await shown(page, 'Unlisted continuation');
    await ready(page);
    await page.locator('.reader-footer-jump').click();
    const focusInside = () => page.evaluate(() => !!document.activeElement?.closest('.reader-chapter-picker'));
    for (let press = 0; press < 14; press++) {
      assert(await focusInside(), 'Focus left the chapter picker');
      await page.keyboard.press(press < 11 ? 'Tab' : 'Shift+Tab');
    }
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => document.activeElement?.classList.contains('reader-footer-jump'));

    // Save for offline, then start offline and reconnect to each kind of server.
    await page.goto(origin + '/novels/resume-fixture');
    await page.getByRole('button', { name: 'Save for offline reading' }).click();
    await page.getByText('is saved for offline use on this device').waitFor();
    for (const [status, notice] of [[200, null], [502, 'could not be reached'], [401, 'Sign-in expired']]) {
      server.status = 200;
      const offline = await context.newPage();
      await offline.addInitScript(() => {
        let online = false;
        Object.defineProperty(navigator, 'onLine', { get: () => online });
        window.reconnect = () => { online = true; window.dispatchEvent(new Event('online')); };
      });
      await offline.goto(origin + '/novels/resume-fixture/read');
      await shown(offline, 'Chapter 3 paragraph 1.');
      await ready(offline);
      await scrollTo(offline, 1500);
      await offline.evaluate(() => { window.openReader = document.querySelector('.reader-shell'); });
      server.status = status;
      await offline.evaluate(() => window.reconnect());
      await offline.waitForTimeout(1500);
      assert(await offline.evaluate(() => window.openReader === document.querySelector('.reader-shell') && window.openReader.isConnected), `Reconnecting (${status}) replaced the reader`);
      assert(Math.abs(await scrollTop(offline) - 1500) < 120, `Reconnecting (${status}) moved the reader`);
      const banner = offline.locator('.session-expired-banner');
      assert(notice ? (await banner.innerText()).includes(notice) : await banner.count() === 0, `Unexpected notice after reconnecting (${status})`);
      await offline.close();
    }
    server.status = 200;

    // Sorting and searching a shelf survive opening a novel; unknown links say so.
    await page.goto(origin + '/library');
    await page.getByLabel('Sort books').selectOption('added');
    await page.getByLabel('Search within current list').fill('structure');
    await visit(page, '/novels/structure-fixture');
    await page.locator('.details-shell').waitFor();
    await page.goBack();
    assert(await page.getByLabel('Sort books').inputValue() === 'added' &&
      await page.getByLabel('Search within current list').inputValue() === 'structure', 'Back lost the sort or search');
    await page.goto(origin + '/novels/no-such-novel');
    await page.getByText('Novel not found').waitFor();
    await context.close();
    console.log(`PASS: resume, reconnect, reading order, downloads and lists at ${size}`);
  }
} finally { await browser.close(); }
