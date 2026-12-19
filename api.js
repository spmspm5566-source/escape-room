// 學生端、教師端共用：Google 登入（Supabase Auth）＋呼叫 Edge Function `escape`（body { action, args }）。
// 假資料模式（ESC_CONFIG.mock）改呼叫本機 /__mock/escape，選帳號登入，不連 Supabase。
(function () {
  const C = window.ESC_CONFIG || {};
  const MOCK = !!C.mock;
  const MOCK_KEY = 'esc-mock-email';
  let sb = null;
  const client = () => (sb ||= window.supabase.createClient(C.url, C.key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } }));

  async function currentEmail() {
    if (MOCK) return sessionStorage.getItem(MOCK_KEY);
    const { data } = await client().auth.getSession();
    return data.session?.user.email ?? null;
  }
  async function signIn(mockEmail) {
    if (MOCK) { sessionStorage.setItem(MOCK_KEY, String(mockEmail || '').trim().toLowerCase()); return; }
    const redirectTo = location.origin + location.pathname + location.search;
    const { error } = await client().auth.signInWithOAuth({ provider: 'google', options: { redirectTo, queryParams: { prompt: 'select_account' } } });
    if (error) throw new Error('Google 登入失敗：' + error.message);
  }
  async function signOut() {
    if (MOCK) { sessionStorage.removeItem(MOCK_KEY); return; }
    await client().auth.signOut();
  }
  async function mockAccounts() {
    return MOCK ? (await fetch('/__mock/accounts')).json() : [];
  }
  async function call(action, args = {}) {
    let r;
    try {
      if (MOCK) {
        const res = await fetch('/__mock/escape', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: sessionStorage.getItem(MOCK_KEY), call: { action, args } }) });
        r = await res.json();
      } else {
        const { data } = await client().auth.getSession();
        const jwt = data.session?.access_token;
        if (!jwt) throw new Error('請先用學校的 Google 帳號登入');
        const res = await fetch(C.url + '/functions/v1/' + (C.fn || 'escape'), {
          method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + jwt, apikey: C.key }, body: JSON.stringify({ action, args }),
        });
        r = await res.json().catch(() => ({ ok: false, error: '伺服器回應格式錯誤（' + res.status + '）' }));
      }
    } catch (e) {
      if (e instanceof Error && /登入/.test(e.message)) throw e;
      throw new Error('連不上伺服器，請檢查網路後再試一次');
    }
    if (!r.ok) throw new Error(r.error);
    return r.data;
  }
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  window.EscApi = { MOCK, currentEmail, signIn, signOut, mockAccounts, call, esc };
})();
