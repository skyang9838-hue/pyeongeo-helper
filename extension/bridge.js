// 평어 도우미 페이지 ↔ 확장 다리. 페이지가 보낸 평어를 이 컴퓨터 크롬 저장소에만 둔다 (밖으로 보내지 않음).
(() => {
  const ready = () => window.postMessage({ type: 'PY_EXT_READY', version: chrome.runtime.getManifest().version, id: chrome.runtime.id }, location.origin);
  ready(); setTimeout(ready, 800);   // 페이지 스크립트가 늦게 듣기 시작해도 알 수 있게 한 번 더
  window.addEventListener('message', e => {
    if (e.source !== window || e.origin !== location.origin) return;
    const m = e.data;
    if (!m || m.type !== 'PY_NEIS_EXPORT' || !m.payload || !Array.isArray(m.payload.tabs)) return;
    const data = { ...m.payload, savedAt: Date.now() };
    chrome.storage.local.set({ pyData: data }, () => {
      window.postMessage({ type: 'PY_NEIS_SAVED', tabs: data.tabs.length }, location.origin);
    });
  });
})();
