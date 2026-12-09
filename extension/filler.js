// 나이스 화면(모든 프레임)에서 돈다. 선생님이 누른 칸(1번 학생)부터 번호 차례로 평어를 넣고 Tab으로 다음 학생 칸으로 간다.
// 저장은 하지 않는다. 평어는 확장 저장소에서 받기만 하고 밖으로 보내지 않는다.
(() => {
  if (window.__pyFiller) return; window.__pyFiller = true;
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  let stop = false, running = false;

  const isVisible = el => { const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return false; const s = getComputedStyle(el); return s.display !== 'none' && s.visibility !== 'hidden'; };
  const isText = el => {
    if (!el || el.nodeType !== 1) return false;
    if (el.tagName === 'TEXTAREA') return !el.disabled;
    if (el.tagName === 'INPUT') { const t = (el.type || 'text').toLowerCase(); return ['text', 'search', ''].includes(t) && !el.disabled; }
    return el.isContentEditable || el.getAttribute('role') === 'textbox';
  };
  const CELL = 'td, [role="gridcell"], [role="cell"], [class*="cl-grid-cell"]';
  const cellOf = el => el && el.closest ? el.closest(CELL) : null;
  // 지금 포커스된 글 칸. 칸(td)만 잡혀 있으면 그 안의 입력창을 찾는다
  function focused() {
    const a = document.activeElement;
    if (!a || a === document.body) return null;
    if (isText(a) && isVisible(a) && !(a.readOnly)) return a;
    const c = cellOf(a) || (a.matches && a.matches(CELL) ? a : null);
    if (c) { const i = c.querySelector('textarea, input[type="text"], input:not([type]), [contenteditable="true"]'); if (i && isVisible(i) && !i.readOnly) { i.focus(); return i; } }
    return null;
  }
  const valueOf = el => el.isContentEditable ? el.textContent : el.value;
  function rowKey(el) {
    const r = el.closest('tr, [role="row"], [class*="cl-grid-row"]');
    return r || Math.round((cellOf(el) || el).getBoundingClientRect().top);
  }
  // 줄 맨 앞의 학생 번호 (나이스 표 줄 글이 "4 김OO ..."로 시작). 못 읽으면 null
  function rowNo(el) {
    const r = el.closest('[role="row"], tr, [class*="cl-grid-row"]'); if (!r) return null;
    const m = (r.innerText || '').trim().match(/^(?:\d+\s*반\s*)?(\d{1,2})(?:\s*번)?\s/);
    return m ? +m[1] : null;
  }
  const leftOf = el => Math.round((cellOf(el) || el).getBoundingClientRect().left);

  function key(target, k, code, kc, shift) {
    for (const type of ['keydown', 'keypress', 'keyup'])
      target.dispatchEvent(new KeyboardEvent(type, { key: k, code, keyCode: kc, which: kc, shiftKey: !!shift, bubbles: true, cancelable: true, view: window }));
  }
  function write(el, text) {
    el.focus();
    if (el.isContentEditable) {
      document.execCommand('selectAll', false, null);
      if (!(document.execCommand('insertText', false, text) && el.textContent === text)) {
        el.textContent = text; el.dispatchEvent(new InputEvent('input', { bubbles: true, data: text }));
      }
    } else {
      el.select && el.select();
      // 사람이 친 것처럼 insertText부터 (그리드가 입력 이벤트를 듣는 경우), 안 되면 값을 바로 넣고 이벤트를 보냄
      if (!(document.execCommand('insertText', false, text) && el.value === text)) {
        const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
        Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, text);
        el.dispatchEvent(new Event('input', { bubbles: true }));
      }
    }
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }
  // 다음 학생 칸: Tab을 눌러 가며 "다른 줄, 같은 열의 글 칸"에 닿을 때까지 (tabs>0이면 그 횟수만큼)
  // 번호가 적힌 표(나이스): 다음 번호 줄의 같은 열 칸을 직접 누른다. 나이스 표는 가짜 Tab 키로는 다음 칸으로 안 간다
  const ROW = '[role="row"], tr, [class*="cl-grid-row"]';
  function numRows() { return [...document.querySelectorAll(ROW)].map(r => ({ r, no: rowNo(r.firstElementChild || r) })).filter(x => x.no != null && isVisible(x.r)); }
  function tap(el) {
    const rc = el.getBoundingClientRect(), x = rc.left + rc.width / 2, y = rc.top + Math.min(rc.height / 2, 20);
    const t = document.elementFromPoint(x, y) || el, o = { bubbles: true, cancelable: true, view: window, clientX: x, clientY: y, button: 0 };
    for (const ty of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'])
      t.dispatchEvent(ty.startsWith('pointer') ? new PointerEvent(ty, { ...o, pointerId: 1, isPrimary: true }) : new MouseEvent(ty, o));
  }
  // 나이스 표: Tab 키를 보내면 칸이 닫히고 포커스가 체크박스로 튀어 버린다(화면이 처음으로 돌아간 적도 있음).
  // 그래서 Tab 없이 "다음 번호 줄의 글 칸을 누르고 → 그 줄에 열린 글 칸에 포커스"로 옮긴다. 앞 칸 글은 칸을 떠날 때 확정된다.
  const colCell = (row, col) => { const cells = [...row.querySelectorAll(CELL)].filter(isVisible); return cells.find(c => Math.abs(Math.round(c.getBoundingClientRect().left) - col) < 12) || cells[cells.length - 1]; };
  async function enterRow(no, col) {
    const x0 = numRows().find(x => x.no === no); if (!x0) return null;
    const c0 = colCell(x0.r, col), orig = c0 ? (c0.innerText || '').trim() : '';   // 들어가기 전 그 줄에 보이던 글
    for (let w = 0; w < 15; w++) {
      const x = numRows().find(x => x.no === no); if (!x) return null;
      const a = document.activeElement;
      if (a && isText(a) && rowNo(a) === no) { a.__pyOrig = orig; await sleep(150); return a; }
      const ta = x.r.querySelector('textarea, input[type="text"], input:not([type])');
      if (ta && isVisible(ta)) ta.focus();
      else if (w % 4 === 0) {
        const cells = [...x.r.querySelectorAll(CELL)].filter(isVisible);
        const cell = cells.find(c => Math.abs(Math.round(c.getBoundingClientRect().left) - col) < 12) || cells[cells.length - 1];
        if (cell) tap(cell);
      }
      await sleep(100);
    }
    return null;
  }
  async function nextByRow(prev, col) {
    const cur = rowNo(prev); if (cur == null) return null;
    const cand = numRows().filter(x => x.no > cur).sort((a, b) => a.no - b.no)[0];
    return cand ? enterRow(cand.no, col) : null;
  }
  // 마지막 학생 글 확정: 바로 위 줄로 옮겨 칸을 떠난다
  async function leaveRow(el, col) {
    const cur = rowNo(el), up = numRows().filter(x => x.no < cur).sort((a, b) => b.no - a.no)[0];
    if (up) await enterRow(up.no, col); else el.blur();
    await sleep(150);
  }
  async function next(prev, col, tabs, wait) {
    if (!(tabs > 0) && rowNo(prev) != null) return nextByRow(prev, col);
    const pr = rowKey(prev), maxTry = tabs > 0 ? tabs : 8;
    for (let k = 0; k < maxTry; k++) {
      const t = document.activeElement && document.activeElement !== document.body ? document.activeElement : prev;
      const before = t;
      key(t, 'Tab', 'Tab', 9);
      await sleep(wait);
      if (document.activeElement === before) {   // Tab 이벤트로 안 움직이면 다음 포커스 가능한 칸으로 직접
        const all = [...document.querySelectorAll('input:not([type="hidden"]):not([disabled]), textarea:not([disabled]), [contenteditable="true"], [tabindex]:not([tabindex="-1"])')].filter(isVisible);
        const i = all.indexOf(before); if (i >= 0 && all[i + 1]) { all[i + 1].focus(); await sleep(60); }
      }
      if (tabs > 0 && k < tabs - 1) continue;
      for (let w = 0; w < 6; w++) {   // 칸에 들어가면 입력창이 늦게 열릴 수 있음
        const f = focused();
        // 나이스 표는 글 칸 하나가 줄을 옮겨 다닌다 → 같은 칸이어도 줄이 바뀌었으면 다음 학생
        if (f && rowKey(f) !== pr && (tabs > 0 || Math.abs(leftOf(f) - col) < 12)) return f;
        await sleep(80);
      }
    }
    return null;
  }

  function banner() {
    let b = document.getElementById('__pyBanner');
    if (!b) {
      b = document.createElement('div'); b.id = '__pyBanner';
      b.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147483647;background:#1b1b1f;color:#fff;font:600 14px/1.5 "Malgun Gothic",sans-serif;padding:12px 16px;border-radius:12px;box-shadow:0 8px 24px rgba(0,0,0,.3);max-width:360px';
      document.documentElement.appendChild(b);
    }
    return b;
  }
  function show(html, done) {
    const b = banner();
    b.innerHTML = html + (done ? '<div style="margin-top:8px;text-align:right"><button id="__pyClose" style="border:0;border-radius:8px;padding:5px 12px;font:inherit;cursor:pointer">닫기</button></div>'
      : '<div style="margin-top:8px;text-align:right"><button id="__pyStop" style="border:0;border-radius:8px;padding:5px 12px;font:inherit;cursor:pointer;background:#ffcf4a">멈추기 (Esc)</button></div>');
    const s = b.querySelector('#__pyStop'); if (s) s.onclick = () => { stop = true; };
    const c = b.querySelector('#__pyClose'); if (c) c.onclick = () => b.remove();
  }
  const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  addEventListener('keydown', e => { if (e.key === 'Escape' && running) stop = true; }, true);

  // 나이스 표(eXBuilder)면 표 데이터에 바로 넣는다 (neis-main.js가 본래 세계에서 처리). 아니면 아래 칸 옮겨 다니기 방식
  function askMain(type, job, ms) {
    return new Promise(res => {
      const id = Math.random().toString(36).slice(2);
      const on = e => { const m = e.data; if (e.source === window && m && m.src === 'py-main' && m.id === id) { removeEventListener('message', on); res(m); } };
      addEventListener('message', on);
      window.postMessage({ src: 'py-ext', type, id, job }, '*');
      setTimeout(() => { removeEventListener('message', on); res(null); }, ms);
    });
  }
  async function runGrid(job) {
    const p = await askMain('PY_GRID_PROBE', null, 600); if (!p || !p.ok) return false;
    show(`평어 도우미 → 나이스 · ${esc(job.label)}<br>넣는 중…`);
    const r = await askMain('PY_GRID_FILL', job, 5000);
    // 화면과 탭이 안 맞으면(창체 화면에 교과 평어 등) 넣지 않고 멈춘다. 예전 칸 옮기기 방식으로 넘어가지 않음
    if (r && r.stop) {
      show(`<b>${esc(job.label)}</b> 넣지 않았어요<br>⚠ ${esc(r.why || '')}`, true);
      chrome.storage.local.set({ lastRun: { done: 0, check: [], label: job.label, at: Date.now(), error: r.why } });
      return true;
    }
    if (!r || !r.ok) return false;
    const res = r.res;
    const where = res.area ? ` (${esc(res.area === '자율' ? '자율·자치활동 동아리활동' : res.area + '활동')} 줄)` : '';
    const lines = [`<b>${esc(job.label)}</b> 넣기 끝${where}`, `넣음 ${res.done}명` + (res.skipFull ? ` · 이미 글 있어 건너뜀 ${res.skipFull}명` : '') + (res.skipNone ? ` · 평어 없음 ${res.skipNone}명` : '') + (res.lastSeen ? ` · ${res.lastSeen}번까지` : '')];
    if (res.skipDup && res.skipDup.length) lines.push(`같은 문장이 이미 있어 건너뜀: ${res.skipDup.join(', ')}번`);
    if (res.over && res.over.length) lines.push(`⚠ 글자 수 한도(${(res.area || res.screen) === '진로' ? '700' : '1,000'}자)를 넘어 안 넣음: ${res.over.join(', ')}번 — 평어를 줄여서 다시 넣으세요`);
    if (res.check.length) lines.push(`⚠ 들어갔는지 확인: ${res.check.join(', ')}번`);
    lines.push('화면에서 확인한 뒤 나이스 [저장]을 직접 누르세요.');
    show(lines.join('<br>'), true);
    chrome.storage.local.set({ lastRun: { ...res, label: job.label, at: Date.now(), how: 'grid' } });
    return true;
  }

  async function run(job) {
    running = true; stop = false;
    try { if (await runGrid(job)) { running = false; return; } } catch (e) { }
    // 창체(자율·진로·동아리)는 칸 옮겨 다니기 방식으로 넣으면 엉뚱한 줄에 들어간다 (창체는 학생 한 명이 여러 줄, 동아리는 첫 숫자 칸이 학년) → 멈춤
    if (job.tab === '자율' || job.tab === '진로' || job.tab === '동아리') {
      running = false;
      const where = job.tab === '동아리' ? '동아리담임 › 동아리활동관리 › 학생부자료기록 탭' : job.tab === '진로' ? '학급담임 › 창의적체험활동 › 진로활동관리' : '학급담임 › 창의적체험활동 › 자율·자치활동(자율활동)관리';
      show(`<b>${esc(job.label)}</b> 넣지 않았어요<br>⚠ 나이스 표를 알아보지 못했어요. ${where}에서 [조회]한 뒤, 표 안의 <b>특기사항 칸</b>을 누르고 다시 [넣기]를 눌러 주세요.`, true);
      return;
    }
    const { label, list, mode, tabs, limit, wait = 160 } = job;   // list: [{n, text}] 번호 차례, text 없으면 건너뜀
    let el = focused();
    if (!el) { running = false; show(`<b>${esc(job.label)}</b> 넣지 않았어요<br>⚠ 나이스 표를 알아보지 못했어요. [조회]한 뒤 표 안의 글 칸을 누르고 다시 [넣기]를 눌러 주세요.`, true); return; }
    const col = leftOf(el), res = { done: 0, skipFull: 0, skipNone: 0, check: [], stoppedAt: null };
    const todo = limit ? list.slice(0, limit) : list;
    const byNo = Object.fromEntries(list.map(x => [x.n, x.text])), lastNo = list.length ? list[list.length - 1].n : 0;
    for (let k = 0; k < todo.length; k++) {
      // 줄에 적힌 번호를 읽어 그 번호의 평어를 넣는다 (전출로 번호가 빠져도 밀리지 않게). 못 읽으면 차례대로
      const seen = rowNo(el), n = seen != null ? seen : todo[k].n, text = seen != null ? (byNo[seen] || '') : todo[k].text;
      if (seen != null && seen > lastNo) break;
      show(`평어 도우미 → 나이스 · ${esc(label)}<br>${n}번 넣는 중 · ${k + 1}/${todo.length}`);
      if (stop) { res.stoppedAt = n; break; }
      // 나이스 표는 칸을 옮긴 직후 앞 학생 글이 칸에 남아 있다 → 줄에 원래 보이던 글을 기준으로 삼고, 건너뛸 때는 칸을 원래 글로 되돌린다
      const orig = el.__pyOrig != null ? el.__pyOrig : null; el.__pyOrig = null;
      const old = orig != null ? orig : (valueOf(el) || '');
      const norm = v => (v || '').replace(/\s+/g, ' ').trim();
      const restore = () => { if (orig != null && norm(valueOf(el)) !== norm(orig)) write(el, orig); };
      if (!text) { res.skipNone++; restore(); }
      else if (mode === 'empty' && old.trim()) { res.skipFull++; restore(); }
      else {
        const v = mode === 'append' && old.trim() ? old.replace(/\s+$/, '') + ' ' + text : text;
        write(el, v); res.done++;
        el.__pyWant = v.slice(0, 12);
      }
      const prevCell = cellOf(el), want = el.__pyWant; el.__pyWant = null;
      if (k === todo.length - 1) { if (seen != null && !(tabs > 0)) await leaveRow(el, col); else { key(el, 'Tab', 'Tab', 9); await sleep(wait); } }   // 마지막 학생도 칸을 떠나 값을 확정
      else {
        const nx = await next(el, col, tabs, wait);
        if (!nx && seen != null) await leaveRow(el, col);   // 앞 학생 글 확정
        if (!nx && seen != null && seen >= lastNo) break;   // 마지막 번호까지 넣음
        if (!nx) { res.stoppedAt = n + 1; res.error = seen != null ? `${n}번 다음 줄을 찾지 못해 멈췄어요. ${n}번이 마지막 학생이면 다 넣은 거예요. 아니면 다음 학생 칸을 누르고 다시 [넣기]를 누르세요.` : `${n + 1}번 학생 칸을 찾지 못해 멈췄어요. 그 칸을 누르고 시작 번호를 ${n + 1}로 해서 다시 하세요.`; break; }
        el = nx;
      }
      const rowNow = seen != null ? (numRows().find(x => x.no === seen) || {}).r : null;
      if (want && rowNow) { if (!(rowNow.innerText || '').replace(/\s/g, '').includes(want.replace(/\s/g, ''))) res.check.push(n); }
      else if (want && seen == null && prevCell && !(prevCell.innerText || '').replace(/\s/g, '').includes(want.replace(/\s/g, '')) && !(valueOf(prevCell.querySelector('textarea,input') || {}) || '').includes(want))
        res.check.push(n);   // 칸 밖으로 나온 뒤 글이 안 보이면 확인 필요
    }
    running = false;
    const lines = [`<b>${esc(label)}</b> 넣기 ${res.stoppedAt && !res.error ? '멈춤' : '끝'}`, `넣음 ${res.done}명` + (res.skipFull ? ` · 이미 글 있어 건너뜀 ${res.skipFull}명` : '') + (res.skipNone ? ` · 평어 없음 ${res.skipNone}명` : '')];
    if (res.check.length) lines.push(`⚠ 들어갔는지 확인: ${res.check.join(', ')}번`);
    if (res.error) lines.push('⚠ ' + esc(res.error));
    lines.push('화면에서 확인한 뒤 나이스 [저장]을 직접 누르세요.');
    show(lines.join('<br>'), true);
    chrome.storage.local.set({ lastRun: { ...res, label, at: Date.now() } });
  }

  // 마지막으로 누른 표 칸 시각 (팝업을 열면 나이스 표가 편집을 닫아 포커스가 빠지므로, 최근에 표 칸을 누른 프레임이면 답한다)
  let gridAt = 0;
  const markCell = e => { if (cellOf(e.target)) gridAt = Date.now(); };
  addEventListener('pointerdown', markCell, true);
  addEventListener('focusin', markCell, true);
  chrome.runtime.onMessage.addListener((m, _s, reply) => {
    if (!m || m.type !== 'PY_FILL') return false;
    if (running) { reply({ busy: true }); return false; }
    // 이 프레임에 누른 "표 안의" 글 칸이 없으면 답하지 않음 (다른 프레임 몫. 메뉴 검색창 같은 데 잘못 넣지 않게 표 칸만)
    const f = focused();
    if (!(f && cellOf(f)) && !(gridAt && Date.now() - gridAt < 30 * 60 * 1000)) return false;
    reply({ started: true, frame: location.href });
    run(m.job);
    return false;
  });
})();
