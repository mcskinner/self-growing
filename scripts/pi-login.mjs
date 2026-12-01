// JSONL-only subprocess. No agent session, tools, HTTP service, or credential output.
import { ModelRuntime } from '@earendil-works/pi-coding-agent';
import { createInterface } from 'node:readline';
import { BrowserLogin } from './browser-login.ts';

const send = value => process.stdout.write(`${JSON.stringify(value)}\n`);
try {
  const runtime = await ModelRuntime.create({ refreshOnCreate: false });
  const providers = runtime.getProviders().filter(provider => provider.auth.oauth)
    .map(provider => ({ id: provider.id, name: provider.auth.oauth.name }));
  if (process.argv[2] === 'providers') {
    send({ providers });
  } else {
    const provider = process.argv[2];
    if (!providers.some(item => item.id === provider)) throw new Error('Unsupported provider');
    const login = new BrowserLogin(runtime, state => send({ state }));
    const input = createInterface({ input: process.stdin });
    input.on('line', line => {
      let command;
      try {
        command = JSON.parse(line);
        if (command.type === 'answer') login.answer(command.promptId, command.value);
        else if (command.type === 'cancel') login.cancel();
        else throw new Error('Unknown command');
        send({ reply: command.id, ok: true });
      } catch { send({ reply: command?.id, ok: false }); }
    });
    input.on('close', () => login.cancel());
    process.on('SIGTERM', () => login.cancel());
    login.start(provider);
    await login.finished;
    await runtime.settleCredentialWrites();
    input.close();
  }
} catch {
  send({ state: { status: 'error', error: 'Pi login helper unavailable. Retry or use pi /login in a terminal.' } });
  process.exitCode = 1;
}
