import { useEffect, useRef, useState } from 'react';

type Status = {
  id: string | null; status: string; active: boolean; provider?: string;
  url?: string; code?: string; error?: string;
  prompt?: { id: string; type: string; message: string; placeholder?: string; options?: { id: string; label: string }[] };
};
async function request<T>(path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  const response = await fetch(`/api/login${path}`, body === undefined ? { cache: 'no-store', signal } : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error((await response.json()).detail || 'Could not contact Pi login');
  return response.json();
}
function loginUrl(value?: string) {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : undefined;
  } catch { return undefined; }
}

export function PiLogin({ blocked, onActive }: { blocked: boolean; onActive: (active: boolean) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<Status>({ id: null, status: 'idle', active: false });
  const [providers, setProviders] = useState<{ id: string; name: string }[]>([]);
  const [provider, setProvider] = useState('');
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const [refreshError, setRefreshError] = useState('');
  const refreshStatus = useRef(() => {});

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    let controller: AbortController | undefined;
    let sequence = 0;
    async function poll() {
      clearTimeout(timer);
      controller?.abort();
      controller = new AbortController();
      const current = ++sequence;
      try {
        const result = await request<Status>('', undefined,
          AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]));
        if (!stopped && current === sequence) {
          setState(result); onActive(result.active); setRefreshError('');
        }
      } catch {
        if (!stopped && current === sequence) {
          setRefreshError('Cannot refresh login status. Reconnecting; do not restart sign-in yet.');
        }
      } finally {
        if (!stopped && current === sequence) timer = setTimeout(() => void poll(), 1000);
      }
    }
    const resume = () => { if (document.visibilityState === 'visible') void poll(); };
    refreshStatus.current = () => void poll();
    window.addEventListener('focus', resume);
    document.addEventListener('visibilitychange', resume);
    void poll();
    return () => {
      stopped = true; clearTimeout(timer); controller?.abort(); refreshStatus.current = () => {};
      window.removeEventListener('focus', resume);
      document.removeEventListener('visibilitychange', resume);
    };
  }, [onActive]);
  useEffect(() => { setValue(''); }, [state.prompt?.id]);
  useEffect(() => {
    if (open) dialog.current?.showModal(); else dialog.current?.close();
  }, [open]);
  useEffect(() => {
    if (!open) return;
    let stopped = false;
    void request<{ providers: { id: string; name: string }[] }>('/providers').then(result => {
      if (!stopped) { setProviders(result.providers); setProvider(current => current || result.providers[0]?.id || ''); }
    }).catch(() => { if (!stopped) setError('Could not load providers. Run npm ci or use pi /login in a terminal.'); });
    return () => { stopped = true; };
  }, [open]);

  async function command(path: string, body: unknown) {
    setSending(true); setError('');
    try {
      await request(path, body);
      // Polling is authoritative: never replay a POST after an uncertain response.
    } catch (err) { setError(err instanceof Error ? err.message : 'Login request failed; check status before retrying.'); }
    finally { setSending(false); setValue(''); refreshStatus.current(); }
  }
  const url = loginUrl(state.url);
  return <>
    <button className="icon-button" aria-label="Pi login" title={state.active ? 'Pi login in progress (experimental)' : 'Pi login (experimental)'}
      aria-haspopup="dialog" onClick={() => { setOpen(true); refreshStatus.current(); }}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
        <circle cx="12" cy="8" r="4" /><path d="M4 21v-2a8 8 0 0 1 16 0v2" />
      </svg>
    </button>
    <dialog ref={dialog} className="pi-login" aria-labelledby="pi-login-title"
      onCancel={event => { event.preventDefault(); setOpen(false); }}>
      <div className="login-heading"><h2 id="pi-login-title">Connect Pi</h2>
        <button className="icon-button" aria-label="Close Pi login" onClick={() => setOpen(false)}>×</button></div>
      <p><strong>Experimental.</strong> Terminal login is the recommended setup path: stop the app and run <code>./install.sh --login</code>. Browser login's real-account handoff is still under review.</p>
      <p>Pi saves provider credentials on this machine, never in chat or browser storage. Authorization links and one-time codes may appear here.</p>
      {!state.active && <form onSubmit={event => { event.preventDefault(); void command('/start', { provider }); }}>
        <label htmlFor="pi-login-provider">Provider</label>
        <select id="pi-login-provider" value={provider} onChange={event => setProvider(event.target.value)}>
          {providers.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
        <button disabled={blocked || sending || !provider}>Start login</button>
      </form>}
      {blocked && <p>Finish the current run and clear unsent messages before starting login.</p>}
      <p role="status">{state.active ? 'Login in progress. Chat is paused until login finishes or is cancelled.'
        : state.status === 'done' ? 'Login saved. New Pi connections will use the saved credentials.'
        : state.status === 'cancelled' ? 'Login cancelled.' : state.status === 'error' ? state.error : 'Existing Pi credentials continue to work.'}</p>
      <button className="quiet-button" onClick={() => refreshStatus.current()}>Refresh status</button>
      {refreshError && <p className="error" role="alert">{refreshError}</p>}
      {state.active && <>
        {url && <p><a href={url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">Open provider sign-in</a></p>}
        {state.code && <p>Device code: <code>{state.code}</code></p>}
        {state.prompt && <form key={state.prompt.id} onSubmit={event => {
          event.preventDefault(); void command('/answer', { loginId: state.id, promptId: state.prompt!.id, value });
        }}>
          {state.prompt.type === 'manual_code' && <p>If the provider returned to a local success page, this fallback field should disappear automatically. Otherwise paste the code or redirect URL here—not in chat.</p>}
          <label htmlFor="pi-login-value">{state.prompt.message}</label>
          {state.prompt.type === 'select'
            ? <select id="pi-login-value" required value={value} onChange={event => setValue(event.target.value)}>
              <option value="">Choose…</option>{state.prompt.options?.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
            </select>
            : <input id="pi-login-value" required value={value} maxLength={16_384} autoComplete="off" spellCheck={false}
              placeholder={state.prompt.placeholder} onChange={event => setValue(event.target.value)} />}
          <button disabled={sending || !value}>Continue</button>
        </form>}
        <button className="quiet-button" disabled={sending} onClick={() => void command('/cancel', { loginId: state.id })}>Cancel login</button>
        <p>Closing this dialog does not cancel login. Reopen it to reconnect. Login expires after ten minutes.</p>
      </>}
      {error && <p className="error" role="alert">{error}</p>}
      <p>API keys and secret prompts remain terminal-only: run <code>pi</code>, then <code>/login</code>.</p>
    </dialog>
  </>;
}
