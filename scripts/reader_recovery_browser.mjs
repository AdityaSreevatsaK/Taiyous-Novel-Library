// Reader recovery, Escape handling and expired sign-in, using the compiled app
// on the production origin. Every request is intercepted; the EPUB is synthetic.
import { chromium } from 'playwright';
import JSZip from 'jszip';

const origin = 'https://taiyous-novel-library.pages.dev';
const base = process.env.SMOKE_URL || 'http://127.0.0.1:4173';
const id = 'cdcdcdcdcdcdcdcdcdcdcdcd';
const readerPath = '/novels/recovery-fixture/read/chapter-1';
const assert = (condition, message) => { if (!condition) throw new Error(message); };

const zip = new JSZip();
zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' });
zip.file('META-INF/container.xml', '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>');
zip.file('OEBPS/content.opf', '<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="uid">urn:taiyou:recovery:fixture</dc:identifier><dc:title>Recovery Fixture</dc:title><dc:language>en</dc:language></metadata><manifest><item id="one" href="one.xhtml" media-type="application/xhtml+xml"/><item id="two" href="missing.xhtml" media-type="application/xhtml+xml"/><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/></manifest><spine><itemref idref="one"/><itemref idref="two"/></spine></package>');
zip.file('OEBPS/nav.xhtml', '<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><body><nav epub:type="toc"><ol><li><a href="one.xhtml">Chapter 1</a></li><li><a href="missing.xhtml">Chapter 2</a></li></ol></nav></body></html>');
zip.file('OEBPS/one.xhtml', '<html xmlns="http://www.w3.org/1999/xhtml"><head><title>Chapter 1</title></head><body><h1>Chapter 1</h1><p>Readable recovery text.</p></body></html>');
// missing.xhtml is deliberately absent, so opening Chapter 2 always fails.
const epub = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
const catalogue = { version: 1, books: [{ id, epubPath: `data/novels/${id}/source.epub`, metadata: {
  id, title: 'Recovery Fixture', author: 'Synthetic Author', originalFileName: 'fixture.epub',
  importedAt: 1, progress: 0, size: epub.length, chapterCount: 2, cloud: true } }] };

const browser = await chromium.launch({ headless: true });
try {
  for (const viewport of [{ width: 1366, height: 768 }, { width: 390, height: 844 }]) {
    const desktop = viewport.width > 700;
    const context = await browser.newContext({ serviceWorkers: 'block', viewport });
    let expired = false;
    await context.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      const json = (status, value) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(value) });
      if (url.pathname === '/api/oauth/login') {
        return route.fulfill({ status: 200, contentType: 'text/html', body: '<title>Mock HF login</title><h1>Mock HF login</h1>' });
      }
      if (url.pathname === '/api/library') {
        if (expired) return json(401, { error: 'fixture' });
        const action = url.searchParams.get('action');
        if (action === 'session') return json(200, { connected: true, repo: 'AdityaSreevatsaK/Taiyous-Novels' });
        if (action === 'personal-bulk') return json(200, { version: 1, materialised: true, records: {} });
        if (action === 'file' && url.searchParams.get('path') === 'data/library.json') return json(200, catalogue);
        if (action === 'file' && url.searchParams.get('path')?.endsWith('/source.epub')) {
          return route.fulfill({ status: 200, contentType: 'application/epub+zip', body: epub });
        }
        return json(404, { error: 'fixture' });
      }
      if (url.pathname.startsWith('/api/')) return json(200, { configured: false, unlocked: false });
      const response = await fetch(base + url.pathname + url.search);
      const headers = Object.fromEntries(response.headers);
      delete headers['content-encoding']; delete headers['content-length'];
      return route.fulfill({ status: response.status, headers, body: Buffer.from(await response.arrayBuffer()) });
    });
    const page = await context.newPage();
    const readable = () => page.waitForFunction(() => document.querySelector('.reader-page iframe')
      ?.contentDocument?.body?.innerText?.includes('Readable recovery text'), null, { timeout: 20000 });
    await page.goto(origin + readerPath);
    await readable();
    await page.getByText('Chapter 1 of 2').waitFor();

    // Escape closes each panel while focus is on its toggle or inside it.
    for (const [toggle, panel] of [['Table of contents', 'Table of contents'], ['Reading preferences', 'Reader preferences']]) {
      if (!desktop && toggle === 'Table of contents') continue;
      const aside = page.locator(`aside.reader-panel[aria-label="${panel}"]`);
      for (const inside of [false, true]) {
        await page.getByRole('button', { name: toggle, exact: true }).click();
        await aside.waitFor();
        if (inside) await aside.locator('input, select, button').last().focus();
        await page.keyboard.press('Escape');
        await aside.waitFor({ state: 'detached', timeout: 5000 });
      }
    }

    // A failed chapter can be retried or left, by keyboard, without reopening.
    const failure = page.locator('.reader-error');
    const retry = failure.getByRole('button', { name: 'Try again' });
    await page.getByRole('button', { name: 'Next chapter' }).click();
    await retry.waitFor({ timeout: 20000 });
    assert(await retry.evaluate(node => node === document.activeElement), 'Try again did not receive focus');
    await page.keyboard.press('Enter');
    await retry.waitFor({ timeout: 20000 });
    await page.keyboard.press('Tab');
    assert(await failure.getByRole('button', { name: 'Back to chapter' })
      .evaluate(node => node === document.activeElement), 'Back to chapter is not next in keyboard order');
    await page.keyboard.press('Enter');
    await failure.waitFor({ state: 'detached', timeout: 20000 });
    await readable();
    await page.waitForFunction(() => !document.querySelector('.reader-chapter-next')?.disabled, null, { timeout: 20000 });
    assert(new URL(page.url()).pathname === readerPath, 'Recovery lost the last readable chapter');

    // Expiry keeps the reader open, and a later successful call clears the notice.
    const banner = page.locator('.session-expired-banner');
    const recheck = () => page.evaluate(() => window.dispatchEvent(new Event('online')));
    assert(await banner.count() === 0, 'A valid session showed the expired notice');
    expired = true;
    await recheck();
    await banner.waitFor({ timeout: 10000 });
    assert((await banner.innerText()).includes('Sign-in expired. Changes are saved on this device.'), 'Unexpected expiry wording');
    await readable();
    expired = false;
    await recheck();
    await banner.waitFor({ state: 'detached', timeout: 10000 });
    expired = true;
    await recheck();
    await banner.waitFor({ timeout: 10000 });
    if (desktop) {
      await page.getByRole('button', { name: 'Go to library home' }).click();
      await page.locator('.app-shell').waitFor();
      await banner.waitFor();
    }
    // The reader wrote its own chapter number, so signing in resumes the saved position.
    const expected = new URL(page.url()).pathname.replace(/\/chapter-\d+$/, '');
    await banner.getByRole('button', { name: 'Sign in again' }).click();
    await page.getByRole('heading', { name: 'Mock HF login' }).waitFor();
    assert(await page.evaluate(() => sessionStorage.getItem('taiyou.oauth-entry-attempt.v1')) === expected,
      'Sign in again did not preserve the current route');
    await context.close();
    console.log(`PASS: reader recovery, Escape and expired sign-in at ${viewport.width}x${viewport.height}`);
  }
} finally { await browser.close(); }
