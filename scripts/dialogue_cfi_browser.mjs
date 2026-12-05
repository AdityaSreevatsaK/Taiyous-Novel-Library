import { build } from 'vite';
import { chromium } from 'playwright';

// Bundle the actual shipping adapter and pinned EPUB.js library into a
// test-only script. Do not add a test entry to the public application.
const bundle = await build({
  configFile: false,
  logLevel: 'error',
  build: {
    write: false, minify: false, emptyOutDir: false,
    lib: { entry: 'scripts/dialogue_cfi_fixture.ts', name: 'TaiyouDialogueFixture', formats: ['iife'] },
  },
});
const outputs = Array.isArray(bundle) ? bundle : [bundle];
const chunk = outputs.flatMap(output => output.output).find(item => item.type === 'chunk');
if (!chunk) throw Error('Dialogue CFI test bundle missing');
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage();
  await page.addScriptTag({ content: chunk.code });
  console.log(await page.evaluate(() => window.TaiyouDialogueFixture.runDialogueCfiChecks()));
} finally {
  await browser.close();
}
