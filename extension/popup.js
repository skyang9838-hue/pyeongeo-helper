const $ = id => document.getElementById(id);
// 창체 탭 이름 → 영역 ('자율·자치'처럼 이름이 달라도 앞글자로 알아봄)
const ccKey = n => /^자율/.test(n) ? '자율' : /^진로/.test(n) ? '진로' : /^동아리/.test(n) ? '동아리' : null;
const GUIDE = {
  교과: '나이스 <b>학급담임 › 성적 › 학기말종합의견</b>에서 과목을 고르고 조회한 뒤, <b>1번 학생 칸을 누르고</b> 여기서 [넣기].',
  자율: '나이스 <b>학급담임 › 창의적체험활동 › 자율·자치활동(자율활동)관리</b>에서 조회한 뒤 <b>아무 학생의 특기사항 칸을 누르고</b> [넣기]. 1학기 글 뒤에 이어 써요. (학생부자료기록 화면에서 넣어도 자율 줄에만 들어가요)',
  진로: '나이스 <b>학급담임 › 창의적체험활동 › 진로활동관리</b>에서 조회한 뒤 <b>아무 학생의 특기사항 칸을 누르고</b> [넣기]. 1학기 글 뒤에 이어 써요. (학생부자료기록 화면에서 넣어도 진로 줄에만 들어가요)',
  동아리: '나이스 <b>동아리담임 › 창의적체험활동 › 동아리활동관리</b>의 <b>학생부자료기록</b> 탭에서 조회한 뒤 <b>아무 학생의 특기사항 칸을 누르고</b> [넣기]. 번호 칸을 읽어 그 번호 학생에게 넣고, 다른 반 학생 줄은 건너뛰어요. 동아리 특기사항은 학생부에 자동으로 안 들어가니, 저장한 뒤 학급담임 학생부자료기록의 [동아리특기사항가져오기]로 이어 붙여요.',
};
let data = null, pref = {};

function cur() { return data.tabs.find(t => t.name === $('tab').value) || data.tabs[0]; }
function setMode(m) { [...$('mode').children].forEach(b => b.classList.toggle('on', b.dataset.m === m)); }
function getMode() { return ($('mode').querySelector('.on') || {}).dataset?.m || 'empty'; }
function fill() {
  const t = cur(), p = pref[t.name] || {};
  setMode(p.mode || (ccKey(t.name) ? 'append' : 'empty'));
  $('tabs').value = p.tabs ?? 0; $('wait').value = p.wait ?? 160;
  $('guide').innerHTML = GUIDE[ccKey(t.name) || '교과'] + '<br>저장은 넣은 뒤 화면을 보고 <b>직접</b> 누르세요.';
}
function remember() {
  const t = cur(); pref[t.name] = { mode: getMode(), tabs: +$('tabs').value || 0, wait: +$('wait').value || 160 };
  chrome.storage.local.set({ pref });
}
function msg(t, warn) { $('msg').textContent = t; $('msg').className = warn ? 'w' : ''; }

chrome.storage.local.get(['pyData', 'pref', 'lastRun'], r => {
  data = r.pyData; pref = r.pref || {};
  if (!data || !data.tabs || !data.tabs.length) { $('none').hidden = false; return; }
  const d = new Date(data.savedAt);
  $('src').textContent = `${data.grade}학년 ${data.cls}반 · ${data.tabs.length}개 · ${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}에 받음`;
  $('tab').innerHTML = data.tabs.map(t => `<option value="${t.name}">${t.name} (${t.rows.length}명)</option>`).join('');
  if (pref.__last && data.tabs.some(t => t.name === pref.__last)) $('tab').value = pref.__last;
  $('main').hidden = false; fill();
  if (r.lastRun) { const l = r.lastRun; msg(`지난번 ${l.label}: 넣음 ${l.done}명${l.skipFull ? ` · 건너뜀 ${l.skipFull}` : ''}${l.check?.length ? ` · 확인 필요 ${l.check.join(',')}번` : ''}${l.error ? ' · 중간에 멈춤' : ''}`); }
});
$('tab').onchange = () => { pref.__last = $('tab').value; chrome.storage.local.set({ pref }); fill(); };
$('mode').onclick = e => { const b = e.target.closest('button'); if (b) { setMode(b.dataset.m); remember(); } };
$('tabs').onchange = remember; $('wait').onchange = remember;

$('go').onclick = async () => {
  const t = cur(), from = Math.max(1, +$('from').value || 1), N = data.num || Math.max(...t.rows.map(r => r.n));
  const map = Object.fromEntries(t.rows.map(r => [r.n, r.text]));
  const list = []; for (let n = from; n <= N; n++) list.push({ n, text: map[n] || '' });
  const job = { label: `${data.grade}-${data.cls} ${t.name}`, tab: ccKey(t.name) || t.name, grade: data.grade, cls: data.cls, list, mode: getMode(), tabs: +$('tabs').value || 0, wait: +$('wait').value || 160, limit: +$('limit').value || 0 };
  remember();
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab) return;
  $('go').disabled = true; msg('나이스 화면에서 누른 칸을 찾는 중…');
  chrome.tabs.sendMessage(tab.id, { type: 'PY_FILL', job }, resp => {
    void chrome.runtime.lastError;
    $('go').disabled = false;
    if (!resp) { msg('나이스 화면에서 1번 학생 칸을 먼저 누른 다음 다시 [넣기]를 눌러 주세요. (나이스 탭이 아니거나, 칸이 안 눌려 있어요)', true); return; }
    if (resp.busy) { msg('이미 넣는 중이에요. 화면 오른쪽 아래를 보세요.', true); return; }
    msg('넣기 시작! 화면 오른쪽 아래에서 진행을 보세요.');
    setTimeout(() => window.close(), 500);   // 창을 닫아 나이스 화면으로 포커스를 돌려줌
  });
};
