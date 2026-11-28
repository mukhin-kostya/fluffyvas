import './styles.css';
import { RuntimeClient } from '../protocol/runtime-client.js';
import type { CodeResult, RequestType, RuntimeRequests, ViewState } from '../protocol/model.js';
import { systemClock, StatusDeadline } from '../protocol/clock.js';
import { validatePastedCodeSize } from '../protocol/runtime-validation.js';
import { labels, errors } from './copy.js';
import { recoveryControls } from './recovery.js';
import { siteStatus } from './site-access.js';
const element = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const consent = element<HTMLInputElement>('consent'), incoming = element<HTMLTextAreaElement>('incoming'), outgoing = element<HTMLTextAreaElement>('outgoing');
const proof = new StatusDeadline();
let busy = false, polling = false, opened = false, restorePending = true, state: ViewState | null = null, codeDeadline = 0, intent = 0;
let actionError: keyof typeof errors | null = null;
const client = new RuntimeClient(chrome.runtime.connect({ name: 'fluffyvas-v1' }), message => {
  if (message.type === 'view.state') apply(message.payload.state);
}, () => { opened = false; invalidateExchange(); showError('CHANNEL_CLOSED'); });
function renderError(): void {
  const code = actionError ?? state?.status.error;
  const box = element('error'); box.textContent = code ? errors[code] : ''; box.hidden = !code;
}
function showError(code: keyof typeof errors): void { actionError = code; renderError(); }
function clearCode(): void { outgoing.value = ''; codeDeadline = 0; element('code-section').hidden = true; }
function clearMaterial(): void { incoming.value = ''; clearCode(); }
function invalidateExchange(): void { ++intent; busy = false; restorePending = false; actionError = null; clearMaterial(); }
function showCode(code: CodeResult, issuedAt: number): void {
  codeDeadline = issuedAt + code.expiresInMs; outgoing.value = code.code;
  element('code-help').textContent = code.kind.endsWith('offer') ? 'Send this complete offer. Your partner will send a reply to import here.' : 'Send this complete reply back. Your partner must import it before you can draw.';
  element('code-section').hidden = systemClock.now() >= codeDeadline;
}
function exchangeEnded(next: ViewState): boolean {
  if (!state) return false;
  const old = state.status, value = next.status;
  const negotiating = ['gathering-offer', 'gathering-reply', 'waiting-for-reply', 'waiting-for-owner', 'connecting', 'synchronizing'].includes(old.state);
  return old.codeRemainingMs > 0 && value.codeRemainingMs === 0 ||
    old.recoveryRole !== null && value.recoveryRole === null ||
    old.state !== 'not-connected' && value.state === 'not-connected' ||
    negotiating && (value.state === 'error' || value.state === 'reconnecting');
}
function controls(): void {
  const phase = state?.status.state ?? 'not-connected';
  const retained = !!state?.status.recoveryRole, storageProblem = state?.status.error === 'STORAGE_FAILED';
  element('leave-help').textContent = storageProblem ? 'The storage operation did not finish. Choose Leave to clear local data; retry Leave if clearing could not be confirmed.' : 'Leaving clears this device now. Your partner is notified when reachable; otherwise their session locks when its proof expires and clears on its own deadline.';
  const generationWait = state?.status.generationWaitMs ?? 0, importWait = state?.status.invalidImportWaitMs ?? 0;
  element<HTMLButtonElement>('create').disabled = !opened || busy || retained || storageProblem || generationWait > 0 || !consent.checked || !['not-connected', 'error'].includes(phase);
  element<HTMLButtonElement>('accept').disabled = !opened || busy || retained || storageProblem || importWait > 0 || !consent.checked || !incoming.value || !['not-connected', 'error'].includes(phase);
  element('create').hidden = retained; element('accept').hidden = retained;
  const recovery = state ? recoveryControls(state.status) : { owner: false, guest: false, text: '' };
  element('recovery-create').hidden = !recovery.owner; element('recovery-accept').hidden = !recovery.guest;
  element<HTMLButtonElement>('recovery-create').disabled = busy || generationWait > 0;
  element<HTMLButtonElement>('recovery-accept').disabled = busy || importWait > 0 || !incoming.value;
  element('recovery-help').textContent = recovery.text; element('recovery-help').hidden = !recovery.text;
  element('cancel').hidden = !['gathering-offer', 'gathering-reply', 'waiting-for-reply', 'waiting-for-owner', 'connecting', 'synchronizing'].includes(phase);
  element('import').hidden = phase !== 'waiting-for-reply';
  element<HTMLButtonElement>('import').disabled = busy || importWait > 0 || !incoming.value;
  const waits = [generationWait > 0 ? `Create another message in ${Math.ceil(generationWait / 1000)}s.` : '',
    importWait > 0 ? `Import another message in ${Math.ceil(importWait / 1000)}s.` : ''].filter(Boolean);
  element('admission').textContent = waits.join(' '); element('admission').hidden = waits.length === 0;
  element('sharing').hidden = phase === 'connected';
  element('leave').hidden = phase === 'not-connected'; element('leave-help').hidden = phase === 'not-connected';
  element('retry').hidden = state?.status.retryMode === 'none' || !state;
  element<HTMLButtonElement>('copy').disabled = systemClock.now() >= codeDeadline;
}
function apply(value: ViewState, issuedAt?: number): void {
  if (exchangeEnded(value)) invalidateExchange();
  if (issuedAt !== undefined) proof.acceptCorrelated(issuedAt, value.status.proofExpiresInMs);
  if (value.status.state !== 'connected' || value.status.proofExpiresInMs === 0) proof.invalidate();
  state = value; element('status').textContent = value.status.state === 'connected' && !proof.valid() ? 'Checking the connection…' : labels[value.status.state];
  element('dot').classList.toggle('connected', value.status.state === 'connected' && proof.valid());
  element('site-status').textContent = siteStatus(value.status.siteAccess);
  element<HTMLButtonElement>('site').textContent = value.status.siteAccess === 'granted' ? 'Show canvas' : 'Allow on this site';
  element('site-help').textContent = value.status.siteAccess === 'granted' ? 'Canvas access is allowed here. Show it again if its frame was closed.' :
    'Click Allow, then accept Chrome’s site-access request in the address bar. Declining keeps your peer session intact.';
  // Once authoritative state owns the same error, its lifetime follows that state.
  // Other local input failures remain readable until the next explicit intent.
  if (actionError === value.status.error) actionError = null;
  renderError();
  if (['connected', 'error', 'not-connected'].includes(value.status.state)) clearCode(); controls();
}
async function action<K extends RequestType>(type: K, payload: RuntimeRequests[K]): Promise<void> {
  if (!opened || (busy && type !== 'session.leave' && type !== 'pair.cancel')) return;
  const owner = ++intent; busy = true; actionError = null; element('error').hidden = true;
  if (type !== 'site.requestAccess') restorePending = false;
  controls();
  if (type === 'session.leave' || type === 'pair.cancel') clearMaterial();
  try {
    const result = await client.request(type, payload);
    if (owner !== intent) return;
    if (!result.outcome.ok) { showError(result.outcome.code); return; }
    if ('code' in result.outcome.result) {
      showCode(result.outcome.result as CodeResult, result.issuedAt);
    }
    if (['pair.acceptOffer', 'pair.acceptReply', 'pair.resumeReply'].includes(type)) incoming.value = '';
    if (type === 'session.leave' || type === 'pair.cancel') clearMaterial();
  } catch { if (owner === intent) showError('CHANNEL_CLOSED'); }
  finally { if (owner === intent) { busy = false; controls(); void refresh(); } }
}
async function refresh(): Promise<void> {
  if (!opened || polling) return; polling = true;
  const owner = intent;
  try { const response = await client.request('view.read', {});
    if (owner !== intent) return;
    if (response.outcome.ok && 'preferences' in response.outcome.result) {
      const value = response.outcome.result as ViewState; apply(value, response.issuedAt);
      if (owner === intent && restorePending && value.status.codeRemainingMs > 0 &&
        ['waiting-for-reply', 'waiting-for-owner'].includes(value.status.state)) {
        const code = await client.request('pair.readCode', {});
        if (owner === intent) {
          restorePending = false;
          if (code.outcome.ok && 'code' in code.outcome.result && state?.status.codeRemainingMs) {
            showCode(code.outcome.result as CodeResult, code.issuedAt); controls();
          }
        }
      }
    }
    else if (!response.outcome.ok) showError(response.outcome.code);
  } catch { if (owner === intent) showError('CHANNEL_CLOSED'); } finally { polling = false; }
}
function click(id: string, work: () => void): void { element(id).addEventListener('click', event => { if (event.isTrusted) work(); }); }
click('create', () => { void action('pair.create', { consent: true }); });
click('accept', () => { void action('pair.acceptOffer', { consent: true, code: incoming.value }); });
click('recovery-create', () => { void action('pair.resumeOffer', {}); });
click('recovery-accept', () => { void action('pair.resumeReply', { code: incoming.value }); });
click('cancel', () => { void action('pair.cancel', {}); });
click('import', () => { void action('pair.acceptReply', { code: incoming.value }); });
click('leave', () => { void action('session.leave', {}); });
click('retry', () => { void action('session.retry', {}); });
click('site', () => { void action('site.requestAccess', {}); });
click('copy', () => {
  if (!outgoing.value || systemClock.now() >= codeDeadline) { invalidateExchange(); return; }
  void navigator.clipboard.writeText(outgoing.value).then(() => { element('code-help').textContent = 'Copied. Send the complete message to your partner.'; }, () => {
    outgoing.focus(); outgoing.select(); element('code-help').textContent = 'Copy is unavailable here. Copy the selected message using your keyboard.';
  });
});
function rejectOversizedInput(): void {
  incoming.value = ''; if (!opened) return;
  const owner = intent;
  // Accounting is independent of a pending exchange and never takes its intent owner.
  try {
    void client.request('pair.rejectOversized', {}).then(result => {
      if (owner === intent && !result.outcome.ok) showError(result.outcome.code);
    }, () => { if (owner === intent) showError('CHANNEL_CLOSED'); }).finally(() => { void refresh(); });
  } catch { if (owner === intent) showError('BUSY'); }
}
consent.addEventListener('change', controls); incoming.addEventListener('input', () => {
  try { validatePastedCodeSize(incoming.value); } catch { rejectOversizedInput(); } controls();
});
incoming.addEventListener('paste', event => {
  if (!event.isTrusted) return;
  try { validatePastedCodeSize(event.clipboardData?.getData('text') ?? ''); }
  catch { event.preventDefault(); rejectOversizedInput(); }
});
void client.open({ kind: 'popup' }).then(result => { opened = result.outcome.ok; controls(); if (opened) void refresh(); });
const timer = setInterval(() => {
  if (state?.status.state === 'connected' && !proof.valid()) { element('status').textContent = 'Checking the connection…'; element('dot').classList.remove('connected'); }
  if (codeDeadline) { const remaining = Math.max(0, Math.ceil((codeDeadline - systemClock.now()) / 1000)); element('countdown').textContent = `${remaining}s remaining`; if (!remaining) invalidateExchange(); }
  void refresh();
}, 500);
document.addEventListener('visibilitychange', () => {
  if (state?.status.state === 'connected' && !proof.valid()) { element('status').textContent = 'Checking the connection…'; element('dot').classList.remove('connected'); }
  if (!document.hidden) void refresh();
});
window.addEventListener('pagehide', () => { clearInterval(timer); invalidateExchange(); client.close(); });
