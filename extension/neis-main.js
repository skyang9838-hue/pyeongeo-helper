// 나이스 페이지의 "본래 세계(MAIN)"에서 돈다. 나이스 표(eXBuilder 그리드)의 데이터에 평어를 바로 넣는다.
// 화면 칸을 옮겨 다니지 않으니 스크롤·남은 글 문제가 없고, 학생이 30명이어도 같다. 저장은 하지 않는다.
// filler.js(확장 세계)와 window.postMessage로만 이야기한다.
//
// 12/9 창체: 학급담임 › 창의적체험활동 › 학생부자료기록 표는 학생 한 명이 5줄이다
//   (자율·자치활동 동아리활동 / 청소년단체 / 방과후 스포츠클럽 / 자율동아리 / 진로활동, 영역은 데이터 열 actScCd·actScNm2).
//   번호만 보고 넣으면 5줄 모두에 들어가 화면에 안 보이는 줄로 간다 → 탭에 맞는 영역 줄 하나에만 넣는다.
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

  // 표 데이터에 영역 열이 있으면 그 열 이름 (창체 학생부자료기록)
  function areaCols(g) {
    let names = [];
    try { names = g.dataSet.getColumnNames() || []; } catch (e) { }
    return { code: names.includes('actScCd') ? 'actScCd' : null, name: ['actScNm2', 'actScNm'].find(c => names.includes(c)) || null };
  }
  const CC = { '자율': 1, '동아리': 1, '진로': 1 };
  // 이 줄이 어느 영역인가. 코드(20·14)나 이름으로 본다. '자율동아리' 줄은 자율이 아니다
  function areaOf(g, i, ac) {
    const code = ac.code ? String(g.dataSet.getValue(i, ac.code) || '') : '';
    const name = ac.name ? String(g.dataSet.getValue(i, ac.name) || '').replace(/\s+/g, ' ').trim() : '';
    if (/자율\s*동아리/.test(name)) return '자율동아리';
    if (code === '20' || /자[율울].{0,3}자치|자[율울]활동/.test(name)) return '자율';
    if (code === '14' || /^진로/.test(name)) return '진로';
    return name || code || '?';
  }
  // 나이스 바이트 (한글 3, 영문·숫자·공백·줄바꿈 1)
  const bytes = t => { let b = 0; for (const ch of t) b += ch.charCodeAt(0) < 128 ? 1 : 3; return b; };
  // 2026 기재요령(참고7): 창체·교과·행발 특기사항은 글자 수 제한 없음 (시스템 입력 범위 안). 2025의 1,000자·700자 한도는 없어짐 → 확장에서 막지 않는다
  const LIMIT = {};
  const norm = s => String(s || '').replace(/\s+/g, '');

  const digits = v => { const m = String(v == null ? '' : v).match(/\d+/); return m ? +m[0] : null; };
  function sameClass(g, i, job) {
    let names = []; try { names = g.dataSet.getColumnNames() || []; } catch (e) { }
    if (job.cls && names.includes('clsNm')) { const c = digits(g.dataSet.getValue(i, 'clsNm')); if (c != null && c !== +job.cls) return false; }
    if (job.grade && names.includes('grd')) { const gr = digits(g.dataSet.getValue(i, 'grd')); if (gr != null && gr !== +job.grade) return false; }
    return true;
  }
  // 누른 칸 → 그리드, 열 이름, 시작 줄, 번호 열
  // 12/9 실제 크롬: 칸을 누른 뒤 확장 팝업을 열면 나이스 표가 편집을 닫아 포커스가 칸에서 빠진다 (창체·동아리 화면)
  //   → 마지막으로 누른 표 칸을 기억해 두고, 포커스가 없으면 그 칸(또는 그때 알아본 표)을 쓴다
  let lastCell = null, lastL = null;
  const rememberCell = e => {
    const c = e.target && e.target.closest && e.target.closest('[role="gridcell"]'); if (!c) return;
    lastCell = c; try { const L = locateFrom(c); if (L) lastL = L; } catch (err) { }
  };
  addEventListener('pointerdown', rememberCell, true);
  addEventListener('focusin', rememberCell, true);
  const shown = g => { try { const d = document.querySelector('[data-ndid="uuid-' + g.uuid + '"]') || document.querySelector('[data-ndid="' + g.uuid + '"]'); return !!(d && d.offsetWidth); } catch (e) { return false; } };
  function locate() {
    const a = document.activeElement;
    let L = a && a.closest && a.closest('[role="gridcell"]') ? locateFrom(a) : null;
    if (!L && lastCell && lastCell.isConnected) L = locateFrom(lastCell);
    if (!L && lastL && shown(lastL.g)) L = lastL;
    return L;
  }
  function locateFrom(el) {
    const f = findGrid(el); if (!f) return null;
    const { g } = f;
    const cell = el.closest('[role="gridcell"]'), row = cell && cell.closest('[role="row"]');
    if (!cell || !row) return null;
    const cells = [...row.querySelectorAll('[role="gridcell"]')];
    // 화면 칸 순서 → 표 열. 숨긴 열(동아리 화면의 부서명·학생개인번호 등)을 빼고 센다.
    // 12/9 실제 사고(저장 전 발견): 숨긴 열을 같이 세서 특기사항 대신 숨은 '부서명' 열에 들어갔다
    const dcol = c => { try { return g.detail.getColumn(c); } catch (e) { return null; } };
    const visCols = []; for (let c = 0; c < g.detail.cellCount; c++) { const cc = dcol(c); if (cc && cc.visible !== false) visCols.push(c); }
    const pos = cell.hasAttribute('aria-colindex') ? +cell.getAttribute('aria-colindex') - 1 : cells.indexOf(cell);
    const isTextCol = c => { const cc = dcol(c); const t = cc && cc.control && cc.control.type; return !!cc && !!cc.columnName && /^(textarea|inputbox|input)$/.test(t || ''); };
    let idx = visCols[pos];
    if ((idx == null || !isTextCol(idx)) && cell.hasAttribute('aria-colindex') && isTextCol(pos)) idx = pos;   // aria-colindex가 숨긴 열까지 센 번호일 때
    if (idx == null || !isTextCol(idx)) {
      // 누른 칸이 글 칸으로 안 맞으면, 보이는 글상자(textarea) 열이 하나뿐일 때만 그 열
      const tas = visCols.filter(c => { const cc = dcol(c); return cc && cc.columnName && cc.control && cc.control.type === 'textarea'; });
      idx = tas.length === 1 ? tas[0] : null;
    }
    if (idx == null) return null;
    const col = dcol(idx).columnName;
    let start = -1;
    try { start = g.getEditRowIndex(); } catch (e) { }
    if (!(start >= 0)) try { start = g.getSelectedRowIndex(); } catch (e) { }
    if (!(start >= 0)) start = 0;   // 넣기는 어차피 첫 줄부터 훑는다. 번호 열 찾기에만 씀
    // 번호 열: 데이터 열 이름 clsNo가 있으면 그것 (동아리담임 학생부자료 화면은 번호 앞에 학년 칸 '6'이 있어 첫 숫자 칸이 학년이다)
    let numCol = -1;
    try { for (let c = 0; c < g.detail.cellCount; c++) { const cc = g.detail.getColumn(c); if (cc && cc.columnName === 'clsNo') { numCol = c; break; } } } catch (e) { }
    if (numCol < 0) for (let c = 0; c < g.columnCount; c++) { let t = ''; try { t = String(g.getCellText(start, c) || '').trim(); } catch (e) { } if (/^\d{1,2}$/.test(t)) { numCol = c; break; } }
    if (numCol < 0) return null;
    return { g, col, start, numCol, ac: areaCols(g) };
  }

  const SUBJ = ['국어', '도덕', '사회', '수학', '과학', '실과', '체육', '음악', '미술', '영어', '바른 생활', '슬기로운 생활', '즐거운 생활'];
  function screenSubjects() {
    const out = [];
    try {
      for (const a of cpr.core.Platform.INSTANCE.getAllRunningAppInstances()) {
        let kids = []; try { kids = a.getContainer().getAllRecursiveChildren(); } catch (e) { continue; }
        for (const c of kids) {
          if (c.type !== 'combobox') continue;
          const el = document.querySelector('[data-ndid="uuid-' + c.uuid + '"]') || document.querySelector('[data-ndid="' + c.uuid + '"]');
          if (!el || !el.offsetWidth) continue;
          const t = String(c.text || '').trim(); if (SUBJ.includes(t)) out.push(t);
        }
      }
    } catch (e) { }
    return out;
  }
  // 이어쓰기: 새 평어를 문장으로 나눠 기존 글에 '통째로' 없는 문장만 붙인다 (부분 글자 겹침으로 건너뛰지 않게)
  const sentences = t => String(t || '').split(/(?<=[.!?。])\s+/).map(x => x.trim()).filter(Boolean);
  function missingPart(old, text) {
    const have = new Set(sentences(old).map(norm));
    return sentences(text).filter(x => !have.has(norm(x))).join(' ');
  }
  // 화면에 맞지 않는 탭이면 이유를 돌려준다 (넣지 않음)
  // 학급담임 › 창의적체험활동 › 자율·자치활동(자율활동)관리 / 진로활동관리 화면: 학생 한 명에 한 줄, 영역 이름 열은 없고
  //   코드 열 actScCd가 모든 줄에서 같다 (자율 20, 진로 14). 12/9 실제 화면(els_sdlce00_m00, els_sdlce04_m00)에서 확인
  function screenArea(L) {
    if (L.ac.name || !L.ac.code) return null;
    let names = []; try { names = L.g.dataSet.getColumnNames() || []; } catch (e) { }
    if (names.includes('clubActDptNm')) return null;
    const n = L.g.dataSet.getRowCount(); if (!n) return null;
    const a = areaOf(L.g, 0, L.ac);
    if (a !== '자율' && a !== '진로') return null;
    for (let i = 1; i < n; i++) if (areaOf(L.g, i, L.ac) !== a) return null;
    return a;
  }
  const SCREEN = { '자율': '자율·자치활동(자율활동)관리', '진로': '진로활동관리' };
  function mismatch(L, tab) {
    let names = []; try { names = L.g.dataSet.getColumnNames() || []; } catch (e) { }
    if (names.includes('clubActDptNm') && tab !== '동아리') return `이 화면은 동아리담임 동아리활동 학생부자료예요. 동아리 탭을 골라 넣어 주세요.`;
    if (tab === '동아리' && !names.includes('clubActDptNm')) return `동아리 평어는 동아리담임 › 창의적체험활동 › 동아리활동관리의 학생부자료기록 탭에서 넣어 주세요.`;
    const hasArea = !!L.ac.name;   // 동아리담임 학생부자료 표에도 actScCd(코드)는 있다 → 영역 이름 열이 있어야 창체 학생부자료기록 표
    if (hasArea && !CC[tab]) return `이 화면은 창체 학생부자료기록이에요. '${tab}' 평어는 학급담임 › 성적 › 학기말종합의견 화면에서 넣어 주세요.`;
    if (hasArea && tab === '동아리') return `동아리 평어는 이 화면이 아니라 동아리담임 메뉴의 동아리활동 특기사항 화면에서 넣어 주세요. 그다음 이 화면의 [동아리특기사항가져오기]로 이어 붙여요.`;
    const one = screenArea(L);
    if (one && !CC[tab]) return `이 화면은 창체 ${SCREEN[one]} 화면이에요. '${tab}' 평어는 학급담임 › 성적 › 학기말종합의견 화면에서 넣어 주세요.`;
    if (one && (tab === '자율' || tab === '진로') && tab !== one) return `이 화면은 ${SCREEN[one]} 화면이에요. 확장에서 '${one}' 탭을 고르거나, '${tab}' 평어는 ${SCREEN[tab]} 화면에서 넣어 주세요.`;
    if (!hasArea && !one && (tab === '자율' || tab === '진로')) return `'${tab}' 평어는 학급담임 › 창의적체험활동 › ${SCREEN[tab]} 화면(또는 학생부자료기록)에서 넣어 주세요.`;
    // 교과: 나이스 화면에서 고른 과목(보이는 콤보 글)이 확장에서 고른 과목과 다르면 막는다 (수학을 조회해 놓고 국어를 넣는 일)
    if (!CC[tab]) { const on = screenSubjects(); if (on.length && !on.includes(tab)) return `나이스 화면은 '${on[0]}' 과목이에요. 확장에서 '${on[0]}'을(를) 고르거나, 나이스에서 '${tab}'을(를) 조회한 뒤 넣어 주세요.`; }
    return null;
  }

  function fill(job) {
    const L = locate(); if (!L) return { ok: false };
    const why = mismatch(L, job.tab || '');
    if (why) return { ok: false, stop: true, why };
    const { g, numCol, ac } = L;
    let col = L.col;
    // 창체 특기사항 열이 있으면 늘 그 열에 (진로활동관리는 옆에 '희망분야' 글 칸도 있어 그걸 눌러도 특기사항에 들어가게)
    try { if ((g.dataSet.getColumnNames() || []).includes('speclActSpablMteCn')) col = 'speclActSpablMteCn'; } catch (e) { }
    const area = ac.name ? job.tab : null;   // 창체 학생부자료기록 표면 이 영역 줄에만
    const one = screenArea(L);               // 자율활동관리·진로활동관리 화면이면 그 영역 (한 줄씩)
    const { list, mode, limit } = job;
    const byNo = Object.fromEntries(list.map(x => [x.n, x.text]));
    const firstNo = list.length ? list[0].n : 1, lastNo = list.length ? list[list.length - 1].n : 0;
    const max = area ? LIMIT[area] : one ? LIMIT[one] : 0;
    try { document.activeElement && document.activeElement.blur && document.activeElement.blur(); } catch (e) { }
    const res = { done: 0, skipFull: 0, skipNone: 0, skipDup: [], over: [], check: [], rows: 0, lastSeen: null, area, screen: one, firstRow: -1 };
    const n = g.dataSet.getRowCount();
    // 어느 표든 맨 첫 줄부터 훑는다 (누른 줄이 몇째 학생이든, 다른 반 줄이 섞여 있든 상관없게). 범위 밖 번호는 그 줄만 건너뜀
    const seen = new Set();
    for (let i = 0; i < n; i++) {
     let no = null;
     try {
      no = +String(g.getCellText(i, numCol) || '').trim();
      if (!(no > 0)) continue;
      if (no < firstNo || no > lastNo) continue;
      if (area && areaOf(g, i, ac) !== area) continue;
      // 반·학년이 섞인 표(여러 반이 모인 동아리)면 평어를 만든 학년·반 줄에만
      if (!sameClass(g, i, job)) continue;
      if (seen.has(no)) continue;   // 한 학생에 한 줄만
      seen.add(no);
      if (limit && res.rows >= limit) break;
      res.rows++; res.lastSeen = no;
      const text = byNo[no] || '';
      const old = String(g.getCellValue(i, col) || '');
      if (!text) { res.skipNone++; continue; }
      if (mode === 'empty' && old.trim()) { res.skipFull++; continue; }
      let add = text;
      if (mode === 'append' && old.trim()) { add = missingPart(old, text); if (!add) { res.skipDup.push(no); continue; } }   // 문장이 이미 다 있음
      const v = mode === 'append' && old.trim() ? old.replace(/\s+$/, '') + ' ' + add : text;
      if (max && bytes(v) > max) { res.over.push(no); continue; }
      g.setCellValue(i, col, v);
      if (String(g.getCellValue(i, col) || '') !== v) res.check.push(no); else { res.done++; if (res.firstRow < 0) res.firstRow = i; }
     } catch (e) { if (no > 0) res.check.push(no); }   // 그 학생만 '확인 필요'로 두고 계속 (이미 넣은 학생은 done에 남음)
    }
    if (!res.rows) return { ok: false, stop: true, why: area ? `이 표에서 '${area}' 영역 줄을 찾지 못했어요. 넣은 것은 없어요.` : `이 표에서 넣을 학생 줄을 찾지 못했어요${job.cls ? ` (${job.grade || ''}학년 ${job.cls}반)` : ''}. 넣은 것은 없어요.` };
    try { g.redraw && g.redraw(); } catch (e) { }
    return { ok: true, res, col };
  }

  addEventListener('message', e => {
    const m = e.data;
    if (e.source !== window || !m || m.src !== 'py-ext') return;
    let out;
    if (m.type === 'PY_GRID_PROBE') out = { ok: !!locate() };
    else if (m.type === 'PY_GRID_FILL') { try { out = fill(m.job); } catch (err) { out = { ok: false, stop: true, why: '넣는 중 오류: ' + String(err) }; } }
    else return;
    window.postMessage({ src: 'py-main', id: m.id, ...out }, '*');
  });
})();
