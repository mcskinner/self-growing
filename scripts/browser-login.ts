import { randomUUID } from 'node:crypto';
import type { ModelRuntime } from '@earendil-works/pi-coding-agent';

type Interaction = Parameters<ModelRuntime['login']>[2];
type Prompt = {
  id: string; type: 'text' | 'manual_code' | 'select'; message: string;
  placeholder?: string; options?: { id: string; label: string }[];
};
export type LoginState = {
  status: 'idle' | 'running' | 'done' | 'cancelled' | 'error';
  url?: string; code?: string; prompt?: Prompt; error?: string;
};

export function safeUrl(value: string) {
  const url = new URL(value);
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) {
    throw new Error('Unsupported login URL');
  }
  return url.href;
}

// Deliberate projection: never serialize the runtime, credentials, or raw errors.
export class BrowserLogin {
  state: LoginState = { status: 'idle' };
  finished: Promise<void> = Promise.resolve();
  private controller?: AbortController;
  private pending?: { id: string; resolve: (value: string) => void };
  private runtime: Pick<ModelRuntime, 'login'>;
  private changed: (state: LoginState) => void;
  private timeoutMs: number;

  constructor(runtime: Pick<ModelRuntime, 'login'>, changed = (_state: LoginState) => {}, timeoutMs = 600_000) {
    this.runtime = runtime; this.changed = changed; this.timeoutMs = timeoutMs;
  }

  start(provider: string) {
    if (this.state.status === 'running') throw new Error('Login already running');
    this.state = { status: 'running' };
    this.changed(this.state);
    const controller = this.controller = new AbortController();
    let expired = false;
    const timeout = setTimeout(() => { expired = true; controller.abort(); }, this.timeoutMs);
    const interaction: Interaction = {
      signal: controller.signal,
      notify: event => {
        if (controller.signal.aborted) return;
        if (event.type === 'auth_url') this.state.url = safeUrl(event.url);
        else if (event.type === 'device_code') {
          this.state.url = safeUrl(event.verificationUri);
          this.state.code = event.userCode;
        } else return; // Ignore arbitrary progress/info strings.
        this.changed(this.state);
      },
      prompt: prompt => new Promise<string>((resolve, reject) => {
        if (prompt.type === 'secret') { reject(new Error('Use terminal login')); return; }
        const signal = AbortSignal.any([controller.signal, ...(prompt.signal ? [prompt.signal] : [])]);
        const id = randomUUID();
        const cleanup = () => {
          signal.removeEventListener('abort', abort);
          if (this.pending?.id === id) {
            this.pending = undefined; delete this.state.prompt; this.changed(this.state);
          }
        };
        const abort = () => { cleanup(); reject(new Error('Prompt cancelled')); };
        if (signal.aborted) { abort(); return; }
        signal.addEventListener('abort', abort, { once: true });
        this.state.prompt = prompt.type === 'select'
          ? { id, type: 'select', message: prompt.message, options: prompt.options.map(({ id, label }) => ({ id, label })) }
          : { id, type: prompt.type, message: prompt.message, placeholder: prompt.placeholder };
        this.pending = { id, resolve: value => { cleanup(); resolve(value); } };
        this.changed(this.state);
      }),
    };
    this.finished = (async () => {
      try {
        // The SDK saves this credential. Intentionally discard the return value.
        await this.runtime.login(provider, 'oauth', interaction);
        this.state = { status: controller.signal.aborted ? 'cancelled' : 'done' };
      } catch {
        this.state = controller.signal.aborted && !expired ? { status: 'cancelled' }
          : { status: 'error', error: expired ? 'Login expired. Please retry.' : 'Login failed. Retry or use pi /login in a terminal.' };
      } finally {
        clearTimeout(timeout); controller.abort(); this.changed(this.state);
      }
    })();
  }

  answer(id: string, value: string) {
    if (!this.pending || this.pending.id !== id) throw new Error('Stale login prompt');
    const prompt = this.state.prompt;
    if (prompt?.type === 'select' && !prompt.options?.some(option => option.id === value)) {
      throw new Error('Invalid selection');
    }
    this.pending.resolve(value);
  }

  cancel() { this.controller?.abort(); }
}
