import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { ModelRuntime } from '@earendil-works/pi-coding-agent';
import { BrowserLogin, safeUrl } from '../scripts/browser-login.ts';

type Interaction = Parameters<ModelRuntime['login']>[2];
function fakeLogin(run: (interaction: Interaction) => Promise<void>) {
  return { login: async (_provider: string, _type: string, interaction: Interaction) => {
    await run(interaction);
    return { type: 'oauth', access: 'PRIVATE_ACCESS_TOKEN', refresh: 'PRIVATE_REFRESH_TOKEN', expires: 123 };
  } } as Pick<ModelRuntime, 'login'>;
}

test('only projected OAuth interaction data is exposed; answers are single-use', async () => {
  const snapshots: string[] = [];
  let value = '';
  const login = new BrowserLogin(fakeLogin(async interaction => {
    interaction.notify({ type: 'progress', message: 'PRIVATE_ACCESS_TOKEN' });
    interaction.notify({ type: 'device_code', userCode: 'USER-CODE', verificationUri: 'https://example.com/device' });
    value = await interaction.prompt({ type: 'manual_code', message: 'Paste authorization code' });
  }), state => snapshots.push(JSON.stringify(state)));
  login.start('example');
  assert.equal(login.state.code, 'USER-CODE');
  assert.equal(login.state.url, 'https://example.com/device');
  assert.throws(() => login.start('example'), /already running/);
  assert.throws(() => login.answer('old-id', 'ignored'), /Stale/);
  const id = login.state.prompt!.id;
  login.answer(id, 'authorization-code');
  assert.throws(() => login.answer(id, 'again'), /Stale/);
  await login.finished;
  assert.equal(value, 'authorization-code');
  assert.deepEqual(login.state, { status: 'done' });
  assert.ok(!snapshots.join('').includes('PRIVATE'));
});

test('secret input and raw provider errors never reach public snapshots', async () => {
  const snapshots: string[] = [];
  const login = new BrowserLogin(fakeLogin(async interaction => {
    await interaction.prompt({ type: 'secret', message: 'PRIVATE_PROVIDER_DATA' });
    throw new Error('PRIVATE_REFRESH_TOKEN');
  }), state => snapshots.push(JSON.stringify(state)));
  login.start('example');
  await login.finished;
  assert.equal(login.state.status, 'error');
  assert.ok(!snapshots.join('').includes('PRIVATE'));
  assert.equal(login.state.prompt, undefined);
  const failed = new BrowserLogin(fakeLogin(async () => { throw new Error('PRIVATE_PROVIDER_ERROR'); }),
    state => snapshots.push(JSON.stringify(state)));
  failed.start('example');
  await failed.finished;
  assert.equal(failed.state.status, 'error');
  assert.ok(!snapshots.join('').includes('PRIVATE'));
});

test('cancellation releases pending input and allows a new login', async () => {
  const login = new BrowserLogin(fakeLogin(async interaction => {
    await interaction.prompt({ type: 'text', message: 'Account' });
  }));
  login.start('example');
  login.cancel();
  await login.finished;
  assert.deepEqual(login.state, { status: 'cancelled' });
  login.start('example');
  login.answer(login.state.prompt!.id, 'account');
  await login.finished;
  assert.equal(login.state.status, 'done');
});

test('callback completion invalidates manual input without failing login', async () => {
  const controller = new AbortController();
  const login = new BrowserLogin(fakeLogin(async interaction => {
    const prompt = interaction.prompt({ type: 'manual_code', message: 'Code', signal: controller.signal });
    const id = login.state.prompt!.id;
    controller.abort();
    assert.throws(() => login.answer(id, 'late'), /Stale/);
    await prompt.catch(() => {});
  }));
  login.start('example');
  await login.finished;
  assert.deepEqual(login.state, { status: 'done' });
});

test('login expiry removes prompts and reports a sanitized failure', async () => {
  const login = new BrowserLogin(fakeLogin(async interaction => {
    await interaction.prompt({ type: 'manual_code', message: 'Code' });
  }), () => {}, 5);
  login.start('example');
  await login.finished;
  assert.equal(login.state.status, 'error');
  assert.match(login.state.error!, /expired/);
  assert.equal(login.state.prompt, undefined);
});

test('select answers are validated and login URLs cannot execute script', async () => {
  const login = new BrowserLogin(fakeLogin(async interaction => {
    await interaction.prompt({ type: 'select', message: 'Account', options: [{ id: 'one', label: 'One' }] });
  }));
  login.start('example');
  assert.throws(() => login.answer(login.state.prompt!.id, 'wrong'), /Invalid selection/);
  login.answer(login.state.prompt!.id, 'one');
  await login.finished;
  assert.throws(() => safeUrl('javascript:alert(1)'));
  assert.throws(() => safeUrl('https://user:password@example.com'));
  assert.equal(safeUrl('https://example.com/login'), 'https://example.com/login');
});

test('native Anthropic loopback callback dismisses proof input and completes login', { timeout: 10_000 }, async () => {
  const directory = await mkdtemp(join(tmpdir(), 'self-growing-callback-'));
  const originalFetch = globalThis.fetch;
  const snapshots: string[] = [];
  let login: BrowserLogin | undefined;
  let exchanged = false;
  try {
    globalThis.fetch = async (input, init) => {
      const url = new URL(input instanceof Request ? input.url : String(input));
      assert.equal(url.href, 'https://platform.claude.com/v1/oauth/token', 'Unexpected external request');
      assert.equal(JSON.parse(String(init?.body)).code, 'OFFLINE_CALLBACK_CODE');
      exchanged = true;
      return Response.json({ access_token: 'PRIVATE_ACCESS_TOKEN', refresh_token: 'PRIVATE_REFRESH_TOKEN', expires_in: 3600 });
    };
    const runtime = await ModelRuntime.create({ authPath: join(directory, 'auth.json'), modelsPath: null,
      modelsStorePath: join(directory, 'catalog.json'), refreshOnCreate: false });
    login = new BrowserLogin(runtime, state => snapshots.push(JSON.stringify(state)), 5000);
    login.start('anthropic');
    async function waitFor(predicate: () => boolean) {
      for (let i = 0; !predicate() && i < 200; i++) await new Promise(resolve => setTimeout(resolve, 5));
      assert(predicate(), 'Expected OAuth step did not appear');
    }
    await waitFor(() => login?.state.prompt?.type === 'select');
    login.answer(login.state.prompt!.id, 'browser');
    await waitFor(() => !!login?.state.url && login.state.prompt?.type === 'manual_code');
    const oldPromptId = login.state.prompt!.id;
    const authorize = new URL(login.state.url!);
    const callback = new URL(authorize.searchParams.get('redirect_uri')!);
    callback.searchParams.set('state', authorize.searchParams.get('state')!);
    callback.searchParams.set('code', 'OFFLINE_CALLBACK_CODE');
    const response = await originalFetch(callback);
    assert.equal(response.status, 200); // The browser success page precedes token exchange.
    await response.text();
    await login.finished;
    assert(exchanged);
    assert.deepEqual(login.state, { status: 'done' });
    assert.throws(() => login!.answer(oldPromptId, 'stale'), /Stale/);
    assert.ok(!snapshots.join('').includes('PRIVATE'));
    assert.ok((await readFile(join(directory, 'auth.json'), 'utf8')).includes('PRIVATE_REFRESH_TOKEN'));
  } finally {
    login?.cancel();
    await login?.finished;
    globalThis.fetch = originalFetch;
    await rm(directory, { recursive: true, force: true });
  }
});

test('real SDK persists OAuth server-side and a fresh runtime can load it', { timeout: 10_000 }, async () => {
  const directory = await mkdtemp(join(tmpdir(), 'self-growing-oauth-'));
  const authPath = join(directory, 'auth.json');
  const options = { authPath, modelsPath: null, modelsStorePath: join(directory, 'catalog.json'), refreshOnCreate: false };
  try {
    const runtime = await ModelRuntime.create(options);
    runtime.registerProvider('anthropic', {
      models: [],
      oauth: {
        name: 'Offline OAuth fixture',
        login: async callbacks => {
          callbacks.onAuth({ url: 'https://example.com/authorize' });
          assert.equal(await callbacks.onPrompt({ message: 'Authorization code' }), 'authorization-code');
          return { access: 'PRIVATE_ACCESS_TOKEN', refresh: 'PRIVATE_REFRESH_TOKEN', expires: Date.now() + 3_600_000 };
        },
        refreshToken: async credentials => credentials,
        getApiKey: credentials => credentials.access,
      },
    });
    const login = new BrowserLogin(runtime);
    login.start('anthropic');
    for (let attempt = 0; !login.state.prompt && attempt < 100; attempt++) await new Promise(resolve => setTimeout(resolve, 5));
    assert.equal(login.state.url, 'https://example.com/authorize');
    login.answer(login.state.prompt!.id, 'authorization-code');
    await login.finished;
    await runtime.settleCredentialWrites();
    assert.deepEqual(login.state, { status: 'done' });
    assert.ok((await readFile(authPath, 'utf8')).includes('PRIVATE_REFRESH_TOKEN'));
    const fresh = await ModelRuntime.create(options);
    assert.ok((await fresh.listCredentials()).some(item => item.providerId === 'anthropic'));

    // A separate real CLI RPC process reads the SDK-written auth store. No prompt,
    // session file, account authorization, network refresh, or model call is made.
    const env: NodeJS.ProcessEnv = { ...process.env, PI_CODING_AGENT_DIR: directory, PI_OFFLINE: '1' };
    for (const key of ['ANTHROPIC_API_KEY', 'ANTHROPIC_OAUTH_TOKEN', 'ANTHROPIC_AUTH_TOKEN']) delete env[key];
    const cli = process.env.PI_LOGIN_TEST_CLI || fileURLToPath(new URL('./cli.js', import.meta.resolve('@earendil-works/pi-coding-agent')));
    const child = spawn(process.execPath, [cli, '--mode', 'rpc', '--offline', '--no-session', '--no-extensions', '--no-skills', '--no-prompt-templates'], {
      cwd: directory, env, stdio: ['pipe', 'pipe', 'ignore'],
    });
    try {
      const response = await new Promise<{ success: boolean; data?: { models?: { provider: string }[] } }>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('CLI credential reload timed out')), 5000);
        const lines = createInterface({ input: child.stdout });
        child.once('error', reject);
        child.once('exit', () => { clearTimeout(timer); reject(new Error('CLI exited before its response')); });
        lines.on('line', line => {
          try {
            const record = JSON.parse(line);
            if (record.id === 'auth-check') { clearTimeout(timer); lines.close(); resolve(record); }
          } catch { /* Non-protocol startup output is not logged. */ }
        });
        child.stdin.write(JSON.stringify({ type: 'get_available_models', id: 'auth-check' }) + '\n');
      });
      assert.equal(response.success, true);
      assert.ok(response.data?.models?.some(model => model.provider === 'anthropic'));
    } finally {
      const exited = new Promise<void>(resolve => child.once('exit', () => resolve()));
      child.kill('SIGKILL');
      if (child.exitCode === null && child.signalCode === null) await exited;
    }
  } finally { await rm(directory, { recursive: true, force: true }); }
});
