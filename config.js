// 連線設定：和自然科闖關系統共用同一個 Supabase 專案（publishable key 可以公開，真正的權限在 Edge Function）。
// 本機假資料伺服器（新版/scripts/escape-mock.ts）會用自己的設定取代這個檔案。
window.ESC_CONFIG = {
  url: 'https://pgwpmbskbrjbibiuaqnd.supabase.co',
  key: 'sb_publishable_lBIn5pJkgM3ElkLuM5wAUQ_HKmKkDe9',
  fn: 'escape',
};
