// Compiled UI with mocked OAuth/backend; never contacts a provider or app server.
import { chromium } from 'playwright';
import { readFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';

const build = path.resolve(process.argv[2] || 'dist');
const artifacts = path.resolve(process.argv[3] || '.local/browser-verification/login');
await mkdir(artifacts, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });
try {
  for (const width of [1440, 390]) {
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    const page = await context.newPage();
    const errors = [], unexpected = [];
    let starts = 0, answers = 0, statusUnavailable = false;
    let state = { status: 'idle', active: false, id: null };
    page.on('pageerror', error => errors.push(String(error)));
    await page.addInitScript(() => {
      window.EventSource = class {
        constructor() {
          window.testEvents = this;
          setTimeout(() => this.onmessage?.({ data: JSON.stringify({ messages: [], busy: false, sessionId: 'one' }) }), 0);
        }
        close() {}
      };
    });
    await page.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.hostname !== 'login.test') { unexpected.push(url.href); return route.abort(); }
      const json = value => route.fulfill({ contentType: 'application/json', body: JSON.stringify(value) });
      if (url.pathname === '/api/login/providers') return json({ providers: [{ id: 'example', name: 'Example provider' }] });
      if (url.pathname === '/api/login') return statusUnavailable
        ? route.fulfill({ status: 503, contentType: 'application/json', body: '{}' }) : json(state);
      if (url.pathname === '/api/login/start') {
        starts++;
        state = { id: `flow-${starts}`, active: true, status: 'running', url: 'https://provider.invalid/authorize', code: 'DEVICE-CODE',
          prompt: { id: 'manual', type: 'manual_code', message: 'Authorization code' } };
        return json(state);
      }
      if (url.pathname === '/api/login/answer') {
        const body = route.request().postDataJSON();
        assert.equal(body.loginId, state.id);
        assert.equal(body.promptId, state.prompt.id);
        answers++;
        if (answers === 1) {
          assert.equal(body.value, 'ONE-TIME-CODE');
          state = { ...state, prompt: { id: 'account', type: 'select', message: 'Account', options: [{ id: 'one', label: 'Personal account' }] } };
        } else {
          assert.equal(body.value, 'one');
          state = { id: state.id, active: false, status: 'done' };
        }
        return json(state);
      }
      if (url.pathname === '/api/login/cancel') {
        assert.equal(route.request().postDataJSON().loginId, state.id);
        state = { id: state.id, active: false, status: 'cancelled' };
        return json(state);
      }
      if (url.pathname.startsWith('/api/')) { unexpected.push(url.pathname); return route.abort(); }
      const name = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
      return route.fulfill({ body: await readFile(path.join(build, name)),
        contentType: name.endsWith('.js') ? 'text/javascript' : name.endsWith('.css') ? 'text/css' : 'text/html' });
    });
    await page.goto('https://login.test/');
    const draft = page.getByRole('textbox', { name: 'Message Pi' });
    await draft.fill('Keep this draft');
    await page.getByRole('button', { name: 'Pi login', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Connect Pi' });
    const start = dialog.getByRole('button', { name: 'Start login' });
    await page.getByLabel('Provider', { exact: true }).selectOption('example');
    await page.evaluate(() => window.testEvents.onmessage({ data: JSON.stringify({ messages: [], busy: true, sessionId: 'one' }) }));
    await page.waitForFunction(() => [...document.querySelectorAll('.pi-login button')].some(button => button.textContent === 'Start login' && button.disabled));
    assert.equal(starts, 0);
    await page.evaluate(() => window.testEvents.onmessage({ data: JSON.stringify({ messages: [], busy: false, sessionId: 'one' }) }));
    await start.click();
    const code = dialog.getByLabel('Authorization code', { exact: true });
    await code.waitFor();
    assert.equal(await dialog.getByRole('link', { name: 'Open provider sign-in' }).getAttribute('href'), 'https://provider.invalid/authorize');
    assert(await dialog.getByText('DEVICE-CODE', { exact: true }).isVisible());
    await dialog.getByRole('button', { name: 'Close Pi login' }).click();
    assert(await page.getByRole('button', { name: 'Send message' }).isDisabled());
    assert.equal(await draft.inputValue(), 'Keep this draft');
    await page.reload();
    await page.getByRole('button', { name: 'Pi login', exact: true }).click();
    await code.waitFor();
    assert.equal(starts, 1, 'Reload/reopen must not start another flow');
    await code.fill('ONE-TIME-CODE');
    await dialog.getByRole('button', { name: 'Continue' }).click();
    await dialog.getByLabel('Account', { exact: true }).selectOption('one');
    await dialog.getByRole('button', { name: 'Continue' }).click();
    await dialog.getByText('Login saved.', { exact: false }).waitFor();
    assert.equal(answers, 2);
    assert(!await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }).includes('ONE-TIME-CODE')));
    await start.click();
    await code.waitFor();
    await page.screenshot({ path: path.join(artifacts, `${width}.png`) });
    assert(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth));
    for (const button of await dialog.getByRole('button').all()) {
      assert(await button.evaluate(element => element.scrollWidth <= element.clientWidth), 'Button label must fit');
    }
    // A provider callback completes while this tab is backgrounded: no manual proof.
    state = { id: state.id, active: false, status: 'done' };
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await dialog.getByText('Login saved.', { exact: false }).waitFor();
    assert.equal(await code.count(), 0);
    assert.equal(answers, 2, 'Automatic callback must not need another submitted proof');
    assert.equal(starts, 2);
    await start.click();
    await code.waitFor();
    statusUnavailable = true;
    await dialog.getByRole('button', { name: 'Refresh status' }).click();
    const stale = dialog.getByText('Cannot refresh login status.', { exact: false });
    await stale.waitFor();
    statusUnavailable = false;
    await dialog.getByRole('button', { name: 'Refresh status' }).click();
    await stale.waitFor({ state: 'hidden' });
    await dialog.getByRole('button', { name: 'Cancel login', exact: true }).click();
    await dialog.getByText('Login cancelled.', { exact: true }).waitFor();
    // Provider-controlled text is rendered as text; even unsafe URLs are not links.
    state = { id: 'unsafe', active: true, status: 'running', url: 'javascript:window.ATTACK=true',
      prompt: { id: 'unsafe', type: 'text', message: '<img src=x onerror="window.ATTACK=true">' } };
    await dialog.getByText('<img src=x onerror="window.ATTACK=true">', { exact: true }).waitFor();
    assert.equal(await dialog.locator('img, script').count(), 0);
    assert.equal(await dialog.getByRole('link').count(), 0);
    assert.equal(await page.evaluate(() => window.ATTACK), undefined);
    assert.deepEqual(errors, []);
    assert.deepEqual(unexpected, []);
    await context.close();
  }
  console.log('PASS: mocked browser OAuth at desktop/narrow widths: start, device link/code, manual code, select, single flow on reload/reopen, paused send/retained draft, success/cancel, callback completion on tab refocus without proof, explicit refresh/status-failure recovery, no code storage, safe rendering/URLs, contained controls, no JS errors/external requests. Not real-account acceptance.');
} finally { await browser.close(); }
