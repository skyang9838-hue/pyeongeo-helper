// 나이스 페이지의 "본래 세계(MAIN)"에서 돈다. 나이스 표(eXBuilder 그리드)의 데이터에 평어를 바로 넣는다.
// 화면 칸을 옮겨 다니지 않으니 스크롤·남은 글 문제가 없고, 학생이 30명이어도 같다. 저장은 하지 않는다.
// filler.js(확장 세계)와 window.postMessage로만 이야기한다.
(() => {
  if (window.__pyMain) return; window.__pyMain = true;

  function findGrid(el) {
    const gd = el && el.closest && el.closest('[role="grid"]');
    if (!gd || !window.cpr || !cpr.core || !cpr.core.Platform) return null;
    const nd = gd.getAttribute('data-ndid') || '';
    let apps = [];
    try { apps = cpr.core.Platform.INSTANCE.getAllRunningAppInstances(); } catch (e) { return null; }
    for (const a of apps) {
      let kids; try { kids = a.getContainer().getAllRecursiveChildren(); } catch (e) { continue; }
      for (const c of kids) if (c.type === 'grid' && c.uuid && (nd === 'uuid-' + c.uuid || nd === c.uuid)) return { g: c, dom: gd };
    }
    return null;
  }

  // 누른 칸 → 그리드, 열 이름, 시작 줄, 번호 열
  function locate() {
    const el = document.activeElement;
    const f = findGrid(el); if (!f) return null;
    const { g } = f;
    const cell = el.closest('[role="gridcell"]'), row = cell && cell.closest('[role="row"]');
    if (!cell || !row) return null;
    const cells = [...row.querySelectorAll('[role="gridcell"]')];
    let idx = cell.hasAttribute('aria-colindex') ? +cell.getAttribute('aria-colindex') - 1 : cells.indexOf(cell);
    let col = null;
    try { const c = g.detail.getColumn(idx); col = c && c.columnName; } catch (e) { }
    if (!col) return null;
    let start = -1;
    try { start = g.getEditRowIndex(); } catch (e) { }
    if (!(start >= 0)) try { start = g.getSelectedRowIndex(); } catch (e) { }
    if (!(start >= 0)) return null;
    let numCol = -1;
    for (let c = 0; c < g.columnCount; c++) { let t = ''; try { t = String(g.getCellText(start, c) || '').trim(); } catch (e) { } if (/^\d{1,2}$/.test(t)) { numCol = c; break; } }
    if (numCol < 0) return null;
    return { g, col, start, numCol };
  }

  function fill(job) {
    const L = locate(); if (!L) return { ok: false };
    const { g, col, start, numCol } = L;
    const { list, mode, limit } = job;
    const byNo = Object.fromEntries(list.map(x => [x.n, x.text]));
    const firstNo = list.length ? list[0].n : 1, lastNo = list.length ? list[list.length - 1].n : 0;
    try { document.activeElement && document.activeElement.blur && document.activeElement.blur(); } catch (e) { }
    const res = { done: 0, skipFull: 0, skipNone: 0, check: [], rows: 0, lastSeen: null };
    const n = g.dataSet.getRowCount();
    for (let i = start; i < n; i++) {
      const no = +String(g.getCellText(i, numCol) || '').trim();
      if (!(no > 0)) continue;
      if (no < firstNo) continue;
      if (no > lastNo) break;
      if (limit && res.rows >= limit) break;
      res.rows++; res.lastSeen = no;
      const text = byNo[no] || '';
      const old = String(g.getCellValue(i, col) || '');
      if (!text) { res.skipNone++; continue; }
      if (mode === 'empty' && old.trim()) { res.skipFull++; continue; }
      const v = mode === 'append' && old.trim() ? old.replace(/\s+$/, '') + ' ' + text : text;
      try { g.setCellValue(i, col, v); } catch (e) { res.check.push(no); continue; }
      if (String(g.getCellValue(i, col) || '') !== v) res.check.push(no); else res.done++;
    }
    return { ok: true, res, col };
  }

  addEventListener('message', e => {
    const m = e.data;
    if (e.source !== window || !m || m.src !== 'py-ext') return;
    let out;
    if (m.type === 'PY_GRID_PROBE') out = { ok: !!locate() };
    else if (m.type === 'PY_GRID_FILL') { try { out = fill(m.job); } catch (err) { out = { ok: false, err: String(err) }; } }
    else return;
    window.postMessage({ src: 'py-main', id: m.id, ...out }, '*');
  });
})();
