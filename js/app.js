const KEY = 'coaching-intelligence-sessions-v1';
const SCORE_NOTE = '각 문항 1~5점, 영역별 3~15점, 총점 21~105점입니다. 원본에 따른 단순 합산이며 역채점 문항은 없습니다. 원본에 등급·규준 기준이 제시되어 있지 않아 높음·낮음 등의 등급은 판정하지 않습니다. 현재의 자기인식을 돌아보는 자료로 활용해 주세요.';
const COMPARE_NOTE = '각 영역은 15점, 총점은 105점 만점입니다. +는 점수 증가, −는 감소, 0은 동일을 뜻합니다. 자기보고 점수의 변화이며 별도의 등급이나 통계적 유의성을 의미하지 않습니다.';

let state = emptyState();

function emptyState() {
  return {
    draftAnswers: Array(21).fill(null),
    editingId: null,
    page: 0,
    sessions: [],
    plans: {},
    studentName: '',
    compareA: null,
    compareB: null,
    planFocus: null,
    planBase: null,
    view: 'diagnose',
    sessionId: null,
    flash: null,
    formDraft: null
  };
}

function $(selector, root) {
  return (root || document).querySelector(selector);
}

function esc(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[ch]));
}

function createId() {
  return 's' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36);
}

function answeredCount(answers) {
  return answers.filter(value => value !== null).length;
}

function sessionById(id) {
  return state.sessions.find(session => session.id === id) || null;
}

function heading(session) {
  return session && session.label ? session.label : '이름 없는 회차';
}

function chrono() {
  return state.sessions.slice().sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    return String(a.completedAt) < String(b.completedAt) ? -1 : 1;
  });
}

function planStorageKey() {
  return (state.planFocus || 'none') + '::' + (state.planBase || 'none');
}

function saveState() {
  const payload = {
    version: 1,
    draftAnswers: state.draftAnswers,
    editingId: state.editingId,
    page: state.page,
    sessions: state.sessions,
    plans: state.plans,
    studentName: state.studentName,
    compareA: state.compareA,
    compareB: state.compareB,
    planFocus: state.planFocus,
    planBase: state.planBase
  };
  try {
    localStorage.setItem(KEY, JSON.stringify(payload));
    const note = $('#storage-note');
    if (note && note.dataset.mode !== 'error') note.textContent = '';
  } catch (error) {
    const note = $('#storage-note');
    if (note) {
      note.dataset.mode = 'error';
      note.textContent = '브라우저 저장을 사용할 수 없습니다. 이 창을 닫기 전에 결과를 내려받아 주세요.';
    }
  }
}

function normalizeSession(raw) {
  if (!raw) return null;
  const answers = CI.clean(raw.answers);
  if (!CI.complete(answers)) return null;
  const id = typeof raw.id === 'string' && /^[A-Za-z0-9_-]{4,48}$/.test(raw.id) ? raw.id : createId();
  return {
    id,
    label: String(raw.label || '').trim().slice(0, 40),
    date: CI.validDate(raw.date) ? raw.date : CI.seoulToday(),
    completedAt: typeof raw.completedAt === 'string' ? raw.completedAt : new Date().toISOString(),
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : (raw.completedAt || new Date().toISOString()),
    answers
  };
}

function makeSession(item, id) {
  const now = new Date().toISOString();
  return {
    id: id || createId(),
    label: String(item.label || '').trim().slice(0, 40),
    date: CI.validDate(item.date) ? item.date : (CI.isoToSeoulDate(item.completedAt) || CI.seoulToday()),
    completedAt: item.completedAt || now,
    updatedAt: now,
    answers: item.answers.slice()
  };
}

function loadState() {
  let raw = null;
  try {
    raw = JSON.parse(localStorage.getItem(KEY));
  } catch (error) {
    raw = null;
    state.flash = { text: '저장된 내용을 읽지 못해 새로 시작합니다.', type: 'error' };
  }
  if (raw && typeof raw === 'object') {
    state.draftAnswers = CI.clean(raw.draftAnswers);
    state.editingId = typeof raw.editingId === 'string' ? raw.editingId : null;
    state.page = Number.isInteger(raw.page) && raw.page >= 0 && raw.page <= 6 ? raw.page : 0;
    state.sessions = Array.isArray(raw.sessions) ? raw.sessions.map(normalizeSession).filter(Boolean) : [];
    state.plans = raw.plans && typeof raw.plans === 'object' ? raw.plans : {};
    state.studentName = String(raw.studentName || '').slice(0, 40);
    state.compareA = typeof raw.compareA === 'string' ? raw.compareA : null;
    state.compareB = typeof raw.compareB === 'string' ? raw.compareB : null;
    state.planFocus = typeof raw.planFocus === 'string' ? raw.planFocus : null;
    state.planBase = typeof raw.planBase === 'string' ? raw.planBase : null;
    return;
  }
  let legacyV2 = null;
  let legacyV1 = null;
  try { legacyV2 = JSON.parse(localStorage.getItem('coaching-intelligence-v2')); } catch (error) { legacyV2 = null; }
  try { legacyV1 = JSON.parse(localStorage.getItem('coaching-intelligence-v1')); } catch (error) { legacyV1 = null; }
  const legacy = CI.fromLegacy(legacyV2, legacyV1, CI.seoulToday());
  if (legacy.sessions.length || legacy.draftAnswers.some(value => value !== null)) {
    state.sessions = legacy.sessions.map(session => makeSession(session));
    state.draftAnswers = legacy.draftAnswers;
    state.flash = { text: '이전에 이 브라우저에 저장된 진단을 가져왔습니다.', type: 'ok' };
    saveState();
  }
}

function repairSlots() {
  const before = String(state.compareA) + '|' + String(state.compareB);
  const list = chrono();
  const ids = new Set(list.map(session => session.id));
  if (state.compareA && !ids.has(state.compareA)) state.compareA = null;
  if (state.compareB && !ids.has(state.compareB)) state.compareB = null;
  if (state.compareA && state.compareA === state.compareB) state.compareB = null;
  if (!state.compareA && list.length) state.compareA = list[0].id;
  if (!state.compareB && list.length > 1) {
    const latest = list.slice().reverse().find(session => session.id !== state.compareA);
    if (latest) state.compareB = latest.id;
  }
  if (before !== String(state.compareA) + '|' + String(state.compareB)) saveState();
}

function resolvePlan() {
  if (state.planFocus === 'draft' && !CI.complete(state.draftAnswers)) state.planFocus = null;
  if (state.planFocus && state.planFocus !== 'draft' && !sessionById(state.planFocus)) state.planFocus = null;
  if (state.planBase && !sessionById(state.planBase)) state.planBase = null;
  if (state.planBase && state.planBase === state.planFocus) state.planBase = null;
  if (!state.planFocus) {
    if (sessionById(state.compareB)) state.planFocus = state.compareB;
    else if (CI.complete(state.draftAnswers)) state.planFocus = 'draft';
    else if (state.sessions.length) state.planFocus = chrono().slice(-1)[0].id;
  }
}

function applyHash() {
  const hash = decodeURIComponent((location.hash || '').replace(/^#/, ''));
  if (hash.startsWith('session-')) {
    state.view = 'session';
    state.sessionId = hash.slice('session-'.length);
    return;
  }
  state.sessionId = null;
  state.view = ['result', 'sessions', 'compare', 'plan', 'diagnose'].includes(hash) ? hash : 'diagnose';
}

function go(view) {
  saveState();
  const next = '#' + view;
  if (location.hash !== next) location.hash = next;
  else render({ scroll: true });
}

function takeFlash() {
  const flash = state.flash;
  state.flash = null;
  if (!flash) return '';
  return `<p class="flash ${flash.type === 'error' ? 'error' : ''}" role="status">${esc(flash.text)}</p>`;
}

function render(options) {
  if (state.editingId && !sessionById(state.editingId)) state.editingId = null;
  repairSlots();
  const flash = takeFlash();
  const formDraft = state.formDraft;
  state.formDraft = null;
  renderRounds();
  renderAside();
  const workspace = $('.workspace');
  workspace.classList.toggle('full', state.view !== 'diagnose' && state.view !== 'result');
  const host = $('#content');
  if (state.view === 'diagnose') renderDiagnose(host, flash);
  else if (state.view === 'result') renderDraftResult(host, flash, formDraft);
  else if (state.view === 'session') renderSavedResult(host, flash, formDraft);
  else if (state.view === 'sessions') renderSessions(host, flash);
  else if (state.view === 'compare') renderCompare(host, flash);
  else renderPlan(host, flash);
  if (options && options.scroll) {
    const panel = $('#content .panel') || host;
    panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

function renderRounds() {
  const count = answeredCount(state.draftAnswers);
  const diagnoseLabel = CI.complete(state.draftAnswers) ? '이번 진단 · 완료' : '이번 진단 · ' + count + '/21';
  const active = view => {
    if (view === 'diagnose') return state.view === 'diagnose' || state.view === 'result';
    if (view === 'sessions') return state.view === 'sessions' || state.view === 'session';
    return state.view === view;
  };
  const button = (view, longText, shortText) => {
    const on = active(view);
    return `<button type="button" class="${on ? 'primary' : 'secondary'}" data-nav="${view}" aria-pressed="${on}"><span class="long">${esc(longText)}</span><span class="short">${esc(shortText)}</span></button>`;
  };
  $('#rounds').innerHTML = `<div><h2>두 번의 진단, 나의 변화</h2><p>진단을 마친 뒤 날짜와 이름(수업 전, 수업 후 등)을 붙여 회차로 저장하세요. 저장한 회차 가운데 두 개를 골라 비교하고, 이어서 개발 방안을 적을 수 있습니다.</p></div><div class="round-buttons">${button('diagnose', diagnoseLabel, '진단')}${button('sessions', '저장된 회차 · ' + state.sessions.length, '회차')}${button('compare', '결과 비교', '비교')}${button('plan', '개발 방안', '방안')}</div><p class="round-help">응답과 저장된 회차는 이 브라우저에 보관됩니다. 다른 기기나 교수님과 나누려면 회차를 내보내거나 가져오세요.</p><button type="button" class="text-button" data-nav="new">새 진단 시작</button>`;
}

function renderAside() {
  const count = answeredCount(state.draftAnswers);
  $('#answered').textContent = String(count);
  $('#progress').value = count;
  $('#domains').innerHTML = CI.domains.map((domain, index) => {
    const done = state.draftAnswers.slice(index * 3, index * 3 + 3).filter(value => value !== null).length;
    const on = state.view === 'diagnose' && state.page === index;
    return `<button type="button" class="${on ? 'active' : ''}" ${on ? 'aria-current="step"' : ''} data-page="${index}"><span>${String(index + 1).padStart(2, '0')} &nbsp;${domain}</span><small>${done}/3</small></button>`;
  }).join('');
}

function renderDiagnose(host, flash) {
  const page = state.page;
  const editing = sessionById(state.editingId);
  const banner = editing ? `<p class="edit-banner">저장된 회차 「${esc(heading(editing))}」을 수정하고 있습니다. 결과에서 다시 저장하면 이 회차가 갱신됩니다.</p>` : '';
  const fields = CI.questions.slice(page * 3, page * 3 + 3).map((question, offset) => {
    const index = page * 3 + offset;
    return `<fieldset id="q${index}"><legend><em>${String(index + 1).padStart(2, '0')}</em>${esc(question)}</legend><div class="options">${CI.labels.map((label, choice) => `<label class="option"><input type="radio" name="q${index}" value="${choice + 1}" ${state.draftAnswers[index] === choice + 1 ? 'checked' : ''}><span><b>${choice + 1}</b>${esc(label)}</span></label>`).join('')}</div></fieldset>`;
  }).join('');
  host.innerHTML = `${flash}<section class="panel">${banner}<div class="section-top"><p class="eyebrow">${String(page + 1).padStart(2, '0')} / ${CI.english[page].toUpperCase()}</p><span>영역 ${page + 1} / 7</span></div><h2>${CI.domains[page]}</h2><p class="hint">각 문항을 읽고 나에게 가장 가까운 응답을 선택해 주세요.</p><form>${fields}</form><p id="message" class="message" role="status"></p><div class="actions"><button type="button" class="secondary" data-action="prev" ${page === 0 ? 'disabled' : ''}>← 이전 영역</button><button type="button" class="primary" data-action="next">${page === 6 ? '최종 결과 보기' : '다음 영역 →'}</button></div><p class="save">선택한 응답은 자동 저장됩니다</p></section>`;
}

function domainBars(sums) {
  return CI.domains.map((domain, index) => `<div class="result-row"><div class="result-line"><b>${domain}</b><span>${sums[index]} / 15점 · 평균 ${CI.averageText(sums[index], 3)}</span></div><div class="bar" role="img" aria-label="${domain} ${sums[index]}점, 15점 만점"><i style="width:${sums[index] / 15 * 100}%"></i></div></div>`).join('');
}

function itemDetails(answers, open) {
  const sums = CI.domainScores(answers);
  return CI.domains.map((domain, index) => `<details ${open ? 'open' : ''} class="include-print"><summary>${domain} <span style="font-weight:400">· ${sums[index]}점</span></summary><table><thead><tr><th scope="col">문항</th><th scope="col">응답 / 점수</th></tr></thead><tbody>${CI.questions.slice(index * 3, index * 3 + 3).map((question, offset) => {
    const number = index * 3 + offset;
    return `<tr><td>${number + 1}. ${esc(question)}</td><td>${esc(CI.labels[answers[number] - 1])}<br><b>${answers[number]}점</b></td></tr>`;
  }).join('')}</tbody></table></details>`).join('');
}

function saveBox(dateValue, labelValue, mode) {
  const primary = mode === 'update' ? '이 회차 업데이트' : '회차로 저장';
  const extra = mode === 'update'
    ? '<button type="button" class="secondary" data-action="save-copy">새 회차로 따로 저장</button>'
    : '<button type="button" class="secondary" data-action="save-new">저장하고 새 진단 시작</button>';
  return `<div class="save-box no-print"><h3>이 결과를 회차로 저장</h3><p class="hint">날짜는 오늘로 채워 두었습니다. 이름은 비워 두어도 됩니다. 예: 수업 전, 수업 후</p><div class="save-grid"><label>날짜<input id="session-date" type="date" value="${esc(dateValue)}" required></label><label>이름<input id="session-label" type="text" maxlength="40" placeholder="예: 수업 전, 수업 후, 3월 실습" value="${esc(labelValue)}"></label></div><div class="result-actions"><button type="button" class="primary" data-action="save">${primary}</button>${extra}</div></div>`;
}

function renderScoreBody(answers, title, hint) {
  const sums = CI.domainScores(answers);
  const total = sums.reduce((sum, value) => sum + value, 0);
  return `<p class="eyebrow">YOUR COACHING PROFILE</p><h2>${esc(title)}</h2><p class="hint">21개 문항 응답 완료 · ${esc(hint)}</p><div class="score-hero"><p>최종 합계 점수</p><strong>${total}</strong><span> / 105점</span><p style="margin-top:12px;font-size:13px">전체 문항 평균 ${CI.averageText(total, 21)} / 5점</p></div><h3>영역별 점수</h3>${domainBars(sums)}<div class="note">${SCORE_NOTE}</div><h3>문항별 응답과 점수</h3>${itemDetails(answers, true)}<p class="copyright">저작권 © 김유천(2025)</p>`;
}

function resultActions(source, id) {
  const who = id ? ` data-id="${esc(id)}"` : '';
  return `<div class="result-actions no-print"><button type="button" class="secondary" data-action="edit" data-source="${source}"${who}>응답 수정</button><button type="button" class="secondary" data-action="csv" data-source="${source}"${who}>결과 CSV 다운로드</button><button type="button" class="secondary" data-action="json" data-source="${source}"${who}>JSON 저장</button><button type="button" class="secondary" data-action="code" data-source="${source}"${who}>코드 복사</button><button type="button" class="secondary" data-action="open-plan" data-source="${source}"${who}>개발 방안</button><button type="button" class="primary" data-action="print">인쇄 / PDF 저장</button></div>`;
}

function renderDraftResult(host, flash, formDraft) {
  if (!CI.complete(state.draftAnswers)) {
    host.innerHTML = `${flash}<section class="panel"><p class="eyebrow">YOUR COACHING PROFILE</p><h2>이번 진단의 코칭지능 결과</h2><p class="note">아직 ${answeredCount(state.draftAnswers)} / 21문항입니다. 모든 문항에 응답하면 결과가 나옵니다.</p><button type="button" class="primary" data-action="goto" data-view="diagnose">이어서 진단</button></section>`;
    return;
  }
  const editing = sessionById(state.editingId);
  const dateValue = formDraft ? formDraft.date : (editing ? editing.date : CI.seoulToday());
  const labelValue = formDraft ? formDraft.label : (editing ? editing.label : '');
  const title = editing ? heading(editing) + ' 코칭지능 결과' : '이번 진단의 코칭지능 결과';
  const hint = editing ? CI.formatKoreanDate(editing.date) : '저장 전';
  host.innerHTML = `${flash}<section class="panel">${renderScoreBody(state.draftAnswers, title, hint)}${saveBox(dateValue, labelValue, editing ? 'update' : 'create')}${resultActions('draft')}</section>`;
}

function renderSavedResult(host, flash, formDraft) {
  const session = sessionById(state.sessionId);
  if (!session) {
    host.innerHTML = `${flash}<section class="panel"><h2>회차를 찾을 수 없습니다</h2><p class="note">삭제되었거나 이 브라우저에 없는 회차입니다.</p><button type="button" class="primary" data-action="goto" data-view="sessions">저장된 회차</button></section>`;
    return;
  }
  const dateValue = formDraft ? formDraft.date : session.date;
  const labelValue = formDraft ? formDraft.label : session.label;
  host.innerHTML = `${flash}<section class="panel">${renderScoreBody(session.answers, heading(session) + ' 코칭지능 결과', CI.formatKoreanDate(session.date))}<div class="save-box no-print"><h3>이름과 날짜</h3><div class="save-grid"><label>날짜<input id="session-date" type="date" value="${esc(dateValue)}"></label><label>이름<input id="session-label" type="text" maxlength="40" value="${esc(labelValue)}" placeholder="예: 수업 전"></label></div><div class="result-actions"><button type="button" class="secondary" data-action="save-meta" data-id="${esc(session.id)}">이름과 날짜 저장</button><button type="button" class="secondary" data-action="delete" data-id="${esc(session.id)}">이 회차 삭제</button></div></div>${resultActions('session', session.id)}</section>`;
}

function slotOptions(selected, allowEmpty) {
  const options = allowEmpty ? '<option value="">선택</option>' : '';
  return options + chrono().map(session => {
    const total = CI.totalScore(session.answers);
    return `<option value="${esc(session.id)}" ${session.id === selected ? 'selected' : ''}>${esc(heading(session))} · ${esc(CI.formatKoreanDate(session.date))} · ${total}점</option>`;
  }).join('');
}

function pickerHtml() {
  return `<div class="compare-picker no-print"><label>1회차<select id="pick-a">${slotOptions(state.compareA, false)}</select></label><label>2회차<select id="pick-b">${slotOptions(state.compareB, state.sessions.length < 2)}</select></label><div class="picker-actions"><button type="button" class="primary" data-action="goto" data-view="compare">이 두 회차 비교</button><button type="button" class="secondary" data-action="swap">회차 바꾸기</button></div></div>`;
}

function miniBars(answers) {
  const sums = CI.domainScores(answers);
  const label = CI.domains.map((domain, index) => domain + ' ' + sums[index]).join(', ');
  return `<div class="mini-bars" role="img" aria-label="${esc(label)}">${sums.map((score, index) => `<span title="${esc(CI.domains[index] + ' ' + score)}"><i style="width:${score / 15 * 100}%"></i></span>`).join('')}</div>`;
}

function renderSessions(host, flash) {
  const cards = chrono().slice().reverse().map(session => {
    const total = CI.totalScore(session.answers);
    const editing = state.editingId === session.id ? ' <em class="tag">수정 중</em>' : '';
    return `<article class="session-card"><div class="session-head"><h3>${esc(heading(session))}${editing}</h3><p>${esc(CI.formatKoreanDate(session.date))} · 총점 ${total} / 105 · 평균 ${CI.averageText(total, 21)}</p></div>${miniBars(session.answers)}<div class="result-actions"><button type="button" class="primary" data-action="open-session" data-id="${esc(session.id)}">결과 보기</button><button type="button" class="secondary" data-action="edit" data-source="session" data-id="${esc(session.id)}">응답 수정</button><button type="button" class="secondary" data-action="json" data-source="session" data-id="${esc(session.id)}">JSON 저장</button><button type="button" class="secondary" data-action="code" data-source="session" data-id="${esc(session.id)}">코드 복사</button><button type="button" class="secondary" data-action="delete" data-id="${esc(session.id)}">삭제</button></div></article>`;
  }).join('');
  const empty = state.sessions.length ? '' : '<p class="note">아직 저장된 회차가 없습니다. 진단을 모두 마치면 결과 화면에서 회차로 저장할 수 있습니다.</p>';
  host.innerHTML = `${flash}<section class="panel"><p class="eyebrow">SAVED SESSIONS</p><h2>저장된 회차</h2><p class="hint">두 회차를 1회차와 2회차로 지정한 뒤 비교할 수 있습니다. 날짜가 이른 쪽을 1회차로 두면 수업 전·후 비교가 자연스럽습니다.</p>${state.sessions.length ? pickerHtml() : ''}${empty}<div class="session-list">${cards}</div><h3>가져오기 · 내보내기</h3><p class="hint">학생은 JSON 파일이나 코드를 옮겨 다른 기기에서 이어서 비교하고, 교수님과 회차를 나눌 수 있습니다.</p><textarea id="import-text" class="import-text" placeholder="내보낸 JSON을 붙여 넣으세요"></textarea><div class="result-actions"><button type="button" class="primary" data-action="import-text">붙여 넣은 내용 가져오기</button><label class="secondary file-button">JSON 파일 선택<input id="import-file" type="file" accept="application/json,.json" hidden></label><button type="button" class="secondary" data-action="export-all" ${state.sessions.length ? '' : 'disabled'}>전체 회차 JSON 저장</button></div><p class="copyright">저작권 © 김유천(2025)</p></section>`;
}

function pairBars(name, a, b, max) {
  return `<div class="pair-chart"><h4>${esc(name)} <small>${max}점 만점</small></h4>${[a, b].map((value, index) => `<div class="pair-row"><span>${index + 1}회차</span><div class="pair-track"><i class="series-${index}" style="width:${value / max * 100}%"></i></div><b>${value}점</b></div>`).join('')}</div>`;
}

function radarSvg(series) {
  const width = 480;
  const height = 440;
  const cx = 240;
  const cy = 214;
  const radius = 122;
  const angle = index => -Math.PI / 2 + (index * 2 * Math.PI) / 7;
  const point = (index, value) => {
    const ratio = Math.max(0, Math.min(15, value)) / 15;
    return [cx + radius * ratio * Math.cos(angle(index)), cy + radius * ratio * Math.sin(angle(index))];
  };
  const polygon = scores => scores.map((value, index) => point(index, value).map(number => number.toFixed(1)).join(',')).join(' ');
  const grid = [5, 10, 15].map(level => `<polygon points="${CI.domains.map((_, index) => point(index, level).map(number => number.toFixed(1)).join(',')).join(' ')}" fill="none" stroke="#dce4dc" stroke-width="1"></polygon>`).join('');
  const axes = CI.domains.map((_, index) => {
    const end = point(index, 15);
    return `<line x1="${cx}" y1="${cy}" x2="${end[0].toFixed(1)}" y2="${end[1].toFixed(1)}" stroke="#dce4dc"></line>`;
  }).join('');
  const labels = CI.domains.map((domain, index) => {
    const spot = point(index, 18.6);
    const anchor = Math.abs(spot[0] - cx) < 12 ? 'middle' : spot[0] > cx ? 'start' : 'end';
    return `<text x="${spot[0].toFixed(1)}" y="${spot[1].toFixed(1)}" text-anchor="${anchor}" dominant-baseline="middle" font-size="13" fill="#203d36">${domain}</text>`;
  }).join('');
  const shapes = series.map(item => `<polygon points="${polygon(item.scores)}" fill="${item.color}" fill-opacity="0.22" stroke="${item.color}" stroke-width="2.5"></polygon>${item.scores.map((value, index) => {
    const spot = point(index, value);
    return `<circle cx="${spot[0].toFixed(1)}" cy="${spot[1].toFixed(1)}" r="3.5" fill="${item.color}"></circle>`;
  }).join('')}`).join('');
  const description = series.map(item => item.label + ' ' + CI.domains.map((domain, index) => domain + ' ' + item.scores[index]).join(', ')).join('. ');
  return `<div class="radar-wrap"><svg viewBox="0 0 ${width} ${height}" role="img" aria-label="두 회차를 겹쳐 그린 영역별 차트. ${esc(description)}">${grid}${axes}${shapes}${labels}</svg></div>`;
}

function changeBoard(groups) {
  const column = (title, rows, tone) => {
    if (!rows.length) return `<article><h3>${title}</h3><p>해당하는 영역이 없습니다.</p></article>`;
    const mark = tone === 'up' ? '가장 많이 높아짐' : tone === 'down' ? '가장 많이 낮아짐' : '';
    const items = rows.map(row => {
      const badge = mark && row.delta === rows[0].delta ? `<span class="badge ${tone === 'down' ? 'down' : ''}">${mark}</span>` : '<span></span>';
      const delta = tone === 'flat' ? `<b>${row.b}점</b>` : `<b class="${row.delta > 0 ? 'up' : 'down'}">${CI.deltaText(row.delta)}</b>`;
      return `<li>${badge}<span>${esc(row.name)}</span>${delta}</li>`;
    }).join('');
    return `<article><h3>${title}</h3><ul>${items}</ul></article>`;
  };
  return `<div class="change-board">${column('높아진 영역', groups.improved, 'up')}${column('낮아진 영역', groups.declined, 'down')}${column('변화가 없는 영역', groups.stayed, 'flat')}</div>`;
}

function comparisonTable(rows) {
  return `<div class="table-scroll"><table class="comparison-table"><caption>변화 = 2회차 점수 − 1회차 점수</caption><thead><tr><th scope="col">영역</th><th scope="col">1회차</th><th scope="col">2회차</th><th scope="col">변화</th><th scope="col">만점</th></tr></thead><tbody>${rows.map(row => `<tr>${row.map((value, index) => index === 0 ? `<th scope="row">${esc(value)}</th>` : `<td>${index === 3 ? CI.deltaText(value) : value}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}

function renderCompare(host, flash) {
  const first = sessionById(state.compareA);
  const second = sessionById(state.compareB);
  if (!first || !second) {
    const lines = state.sessions.length
      ? chrono().slice().reverse().map(session => `<p>${esc(heading(session))}: 완료 · ${esc(CI.formatKoreanDate(session.date))}</p>`).join('')
      : '<p>저장된 회차가 없습니다.</p>';
    host.innerHTML = `${flash}<section class="panel comparison"><p class="eyebrow">BEFORE & AFTER</p><h2>1회차 · 2회차 결과 비교</h2><p class="note">두 회차를 모두 저장하면 비교표와 그래프가 표시됩니다. 진단을 마친 뒤 결과 화면에서 회차로 저장해 주세요.</p>${lines}<p class="copyright">저작권 © 김유천(2025)</p></section>`;
    return;
  }
  const rows = comparisonRows(first.answers, second.answers);
  const groups = CI.changeGroups(CI.domainScores(first.answers), CI.domainScores(second.answers));
  const totalDelta = rows[7][3];
  host.innerHTML = `${flash}<section class="panel comparison"><p class="eyebrow">BEFORE & AFTER</p><h2>1회차 · 2회차 결과 비교</h2><p class="hint">1회차: ${esc(heading(first))} · ${esc(CI.formatKoreanDate(first.date))} · 2회차: ${esc(heading(second))} · ${esc(CI.formatKoreanDate(second.date))}</p>${pickerHtml()}<div class="compare-totals"><div><span>1회차 총점</span><strong>${rows[7][1]}<small> / 105</small></strong></div><div><span>2회차 총점</span><strong>${rows[7][2]}<small> / 105</small></strong></div><div><span>점수 변화</span><strong class="${totalDelta > 0 ? 'up' : totalDelta < 0 ? 'down' : ''}">${CI.deltaText(totalDelta)}<small>점</small></strong></div></div><p class="change-sentence">${esc(CI.totalChangeSentence(rows[7][1], rows[7][2]))}</p><h3>영역 레이더</h3><p class="chart-legend"><span class="legend-one">1회차</span><span class="legend-two">2회차</span></p>${radarSvg([{ label: '1회차 ' + heading(first), color: '#739285', scores: CI.domainScores(first.answers) }, { label: '2회차 ' + heading(second), color: '#3258a0', scores: CI.domainScores(second.answers) }])}<h3>높아진 영역, 낮아진 영역, 그대로인 영역</h3>${changeBoard(groups)}<h3>영역별 점수 비교표</h3>${comparisonTable(rows)}<h3>영역별 비교 그래프</h3><p class="chart-legend"><span class="legend-one">1회차</span><span class="legend-two">2회차</span></p>${rows.slice(0, 7).map(row => pairBars(row[0], row[1], row[2], 15)).join('')}<h3>총점 비교 그래프</h3>${pairBars('최종 합계', rows[7][1], rows[7][2], 105)}<p class="note">${COMPARE_NOTE}</p><details open class="include-print"><summary>21개 문항별 점수 비교</summary><div class="table-scroll"><table class="comparison-table"><thead><tr><th scope="col">문항</th><th scope="col">1회차</th><th scope="col">2회차</th><th scope="col">변화</th></tr></thead><tbody>${CI.questions.map((question, index) => `<tr><th scope="row">${index + 1}. ${esc(question)}</th><td>${first.answers[index]}</td><td>${second.answers[index]}</td><td>${CI.deltaText(second.answers[index] - first.answers[index])}</td></tr>`).join('')}</tbody></table></div></details><p class="hint no-print">비교와 개발 방안을 한 번에 인쇄하려면 개발 방안 화면에서 요약 인쇄를 누르세요.</p><p class="copyright">저작권 © 김유천(2025)</p><div class="result-actions no-print"><button type="button" class="secondary" data-action="compare-csv">비교표 CSV 다운로드</button><button type="button" class="secondary" data-action="open-plan-pair">개발 방안</button><button type="button" class="primary" data-action="print">비교 결과 인쇄 / PDF 저장</button></div></section>`;
}

function comparisonRows(answersA, answersB) {
  const first = CI.domainScores(answersA);
  const second = CI.domainScores(answersB);
  const rows = CI.domains.map((domain, index) => [domain, first[index], second[index], second[index] - first[index], 15]);
  const totalA = first.reduce((sum, value) => sum + value, 0);
  const totalB = second.reduce((sum, value) => sum + value, 0);
  rows.push(['최종 합계', totalA, totalB, totalB - totalA, 105]);
  return rows;
}

function focusAnswers(id) {
  if (id === 'draft') return CI.complete(state.draftAnswers) ? state.draftAnswers : null;
  const session = sessionById(id);
  return session ? session.answers : null;
}

function focusMeta(id) {
  if (id === 'draft') return { label: '이번 진단', date: '저장 전', answers: state.draftAnswers };
  const session = sessionById(id);
  if (!session) return null;
  return { label: heading(session), date: CI.formatKoreanDate(session.date), answers: session.answers, session };
}

function itemHighlights(domainIndex, latest, previous) {
  const notes = [];
  for (let offset = 0; offset < 3; offset += 1) {
    const number = domainIndex * 3 + offset;
    const score = latest[number];
    const before = previous ? previous[number] : null;
    if (before !== null && score < before) notes.push('문항 ' + (number + 1) + '이 ' + before + '점에서 ' + score + '점으로 낮아졌습니다.');
    else if (score <= 2) notes.push('문항 ' + (number + 1) + ' 응답이 ' + score + '점입니다.');
  }
  return notes;
}

function practiceList(items) {
  return `<ul>${items.map(item => `<li><span class="item-tag">문항 ${item.items.join('·')}</span>${esc(item.text)}</li>`).join('')}</ul>`;
}

function planControls() {
  const focusOptions = [];
  if (CI.complete(state.draftAnswers)) {
    focusOptions.push(`<option value="draft" ${state.planFocus === 'draft' ? 'selected' : ''}>이번 진단 · ${CI.totalScore(state.draftAnswers)}점</option>`);
  }
  chrono().forEach(session => {
    focusOptions.push(`<option value="${esc(session.id)}" ${session.id === state.planFocus ? 'selected' : ''}>${esc(heading(session))} · ${esc(CI.formatKoreanDate(session.date))} · ${CI.totalScore(session.answers)}점</option>`);
  });
  const baseOptions = ['<option value="">비교 없음</option>'].concat(chrono().filter(session => session.id !== state.planFocus).map(session => `<option value="${esc(session.id)}" ${session.id === state.planBase ? 'selected' : ''}>${esc(heading(session))} · ${esc(CI.formatKoreanDate(session.date))}</option>`));
  return `<div class="compare-picker plan-controls no-print"><label>기준 회차 (이번 점수)<select id="plan-focus">${focusOptions.join('')}</select></label><label>비교할 이전 회차<select id="plan-base">${baseOptions.join('')}</select></label></div>`;
}

function renderPlan(host, flash) {
  resolvePlan();
  const latest = focusAnswers(state.planFocus);
  const meta = focusMeta(state.planFocus);
  if (!latest || !meta) {
    host.innerHTML = `${flash}<section class="panel"><p class="eyebrow">DEVELOPMENT</p><h2>코칭지능 개발 방안</h2><p class="note">21개 문항에 모두 응답하거나 저장된 회차를 고르면, 점수가 낮거나 내려간 영역을 중심으로 연습 안내가 만들어집니다.</p><button type="button" class="primary" data-action="goto" data-view="diagnose">진단으로 가기</button></section>`;
    return;
  }
  const baseSession = sessionById(state.planBase);
  const previous = baseSession ? baseSession.answers : null;
  const latestScores = CI.domainScores(latest);
  const rows = CI.profileRows(latestScores, previous ? CI.domainScores(previous) : null);
  const picked = CI.prioritize(latestScores, previous ? CI.domainScores(previous) : null);
  const pickedSet = new Set(picked.map(item => item.index));
  const cards = picked.map((item, order) => planCard(item, rows, latest, previous, order)).join('');
  const extras = CI.domains.map((domain, index) => pickedSet.has(index) ? '' : planCard(rows[index], rows, latest, previous, null)).join('');
  const summary = planSummary(meta, latestScores, baseSession, previous);
  const draftNote = state.planFocus === 'draft' ? '<p class="hint no-print">이 방안은 아직 회차로 저장하지 않은 이번 진단을 기준으로 합니다. 결과 화면에서 저장하면 다른 기기에서도 이어서 볼 수 있습니다.</p>' : '';
  host.innerHTML = `${flash}<section class="panel plan-sheet"><p class="eyebrow">DEVELOPMENT</p><h2>코칭지능 개발 방안</h2><p id="student-print" class="student-print">${esc(state.studentName.trim())}</p><p class="hint">아래는 이번 점수와, 비교가 있으면 점수 변화를 보고 고른 연습 안내입니다. 규준에 따른 높음·낮음 등급은 아니며, 효과에 대한 통계나 연구 결과는 적지 않았습니다.</p>${planControls()}${draftNote}${summary}<h3>먼저 연습할 영역</h3><p class="hint">우선으로 둔 곳은 ${picked.map(item => esc(item.name)).join(', ')}입니다. 응답자 자신의 점수 안에서 순서를 정한 것이며, 집단 규준과 비교한 결과가 아닙니다.</p>${cards}<details class="extra-domains"><summary>다른 영역의 연습도 보기</summary>${extras}</details><h3>나의 실행 계획</h3><p class="hint">안내를 읽고, 2주 안에 실제로 해 볼 것만 적어 주세요. 어느 영역에서, 언제, 무엇을 할 것인지가 드러나면 충분합니다.</p><label class="no-print">인쇄에 넣을 이름 (선택)<input id="student-name" type="text" maxlength="40" autocomplete="name" placeholder="이름"></label><label class="plan-label" for="plan-text">내가 해 볼 것</label><textarea id="plan-text" class="plan-input" maxlength="5000" placeholder="예: 다음 실습 세션에서 고객이 말하는 동안 다음 질문을 미리 만들지 않는다. 세션 직후 5분 동안 주의가 끊긴 순간을 세 가지 적는다."></textarea><div id="plan-print" class="plan-print-text"></div><p class="save no-print">실행 계획은 자동 저장됩니다</p><section class="refs"><h3>근거 문헌</h3><p>김유천 (2025). 코칭학: 이론과 실제. 학지사.</p></section><p class="copyright">저작권 © 김유천(2025)</p><div class="result-actions no-print"><button type="button" class="primary" data-action="print">요약 인쇄 / PDF 저장</button></div></section>`;
  const key = planStorageKey();
  const box = $('#plan-text');
  box.value = String(state.plans[key] || '');
  $('#plan-print').textContent = box.value.trim() || '작성한 실행 계획이 없습니다.';
  const name = $('#student-name');
  if (name) name.value = state.studentName;
}

function planSummary(meta, latestScores, baseSession, previous) {
  const total = latestScores.reduce((sum, value) => sum + value, 0);
  if (!previous || !baseSession) {
    return `<div class="summary-block"><h3>진단 요약</h3><p><strong>${esc(meta.label)}</strong> · ${esc(meta.date)} · 총점 ${total} / 105 · 평균 ${CI.averageText(total, 21)}</p>${domainBars(latestScores)}<details class="include-print"><summary>문항별 응답</summary>${itemDetails(meta.answers, false)}</details></div>`;
  }
  const rows = comparisonRows(previous, meta.answers);
  const groups = CI.changeGroups(CI.domainScores(previous), latestScores);
  return `<div class="summary-block"><h3>두 회차 요약</h3><p><strong>1회차 ${esc(heading(baseSession))}</strong> · ${esc(CI.formatKoreanDate(baseSession.date))} · 총점 ${rows[7][1]} / 105</p><p><strong>2회차 ${esc(meta.label)}</strong> · ${esc(meta.date)} · 총점 ${rows[7][2]} / 105 · 평균 ${CI.averageText(total, 21)}</p><p class="change-sentence">${esc(CI.totalChangeSentence(rows[7][1], rows[7][2]))}</p><h3>영역 레이더</h3><p class="chart-legend"><span class="legend-one">1회차</span><span class="legend-two">2회차</span></p>${radarSvg([{ label: '1회차', color: '#739285', scores: CI.domainScores(previous) }, { label: '2회차', color: '#3258a0', scores: latestScores }])}${changeBoard(groups)}<h3>영역별 점수 비교표</h3>${comparisonTable(rows)}<p class="note">${COMPARE_NOTE}</p><details class="include-print"><summary>21개 문항별 점수 비교</summary><div class="table-scroll"><table class="comparison-table"><thead><tr><th scope="col">문항</th><th scope="col">1회차</th><th scope="col">2회차</th><th scope="col">변화</th></tr></thead><tbody>${CI.questions.map((question, index) => `<tr><th scope="row">${index + 1}. ${esc(question)}</th><td>${previous[index]}</td><td>${meta.answers[index]}</td><td>${CI.deltaText(meta.answers[index] - previous[index])}</td></tr>`).join('')}</tbody></table></div></details></div>`;
}

function planCard(item, allRows, latest, previous, order) {
  const guide = CIGuidance[item.index];
  const highlights = itemHighlights(item.index, latest, previous);
  const reason = order === null ? '' : `<p>${esc(CI.priorityReason(item, allRows))}</p>`;
  const scoreLine = item.delta === null
    ? item.score + ' / 15점 · 평균 ' + CI.averageText(item.score, 3)
    : '1회차 ' + item.prev + '점 → 2회차 ' + item.score + '점 · ' + CI.deltaText(item.delta);
  const questions = [0, 1, 2].map(offset => {
    const number = item.index * 3 + offset;
    const before = previous ? previous[number] : null;
    const declined = before !== null && latest[number] < before;
    const low = latest[number] <= 2;
    const delta = before === null ? '' : ' · 1회차 ' + before + '점';
    return `<li class="${declined || low ? 'is-focus' : ''}"><span>${number + 1}. ${esc(CI.questions[number])}</span><b>${esc(CI.labels[latest[number] - 1])} · ${latest[number]}점${delta}</b></li>`;
  }).join('');
  const titlePrefix = order === null ? '' : (order + 1) + '. ';
  return `<article class="plan-card"><h3>${titlePrefix}${esc(item.name)}</h3><p class="score-line">${esc(scoreLine)}</p>${reason}${highlights.length ? `<p class="hint">${esc(highlights.join(' '))} 아래 연습 중 해당 문항 번호가 붙은 것부터 보면 됩니다.</p>` : ''}<ol class="item-list">${questions}</ol><div class="practice"><h4>매일 돌아볼 질문</h4>${practiceList(guide.daily)}<h4>일주일에 한 번 성찰</h4>${practiceList(guide.weekly)}<h4>세션에서 해볼 행동</h4>${practiceList(guide.inSession)}<h4>동료와 하는 연습</h4>${practiceList(guide.peer)}</div></article>`;
}

function readSaveFields() {
  const date = $('#session-date') ? $('#session-date').value : '';
  const label = $('#session-label') ? $('#session-label').value.trim().slice(0, 40) : '';
  if (!CI.validDate(date)) return { error: '날짜를 확인해 주세요.', date, label };
  return { date, label };
}

function migrateDraftPlans(newId) {
  Object.keys(state.plans).forEach(key => {
    if (!key.startsWith('draft::')) return;
    const next = newId + key.slice('draft'.length);
    if (!state.plans[next]) state.plans[next] = state.plans[key];
  });
  if (state.planFocus === 'draft') state.planFocus = newId;
}

function updateSession(id, fields) {
  const session = sessionById(id);
  if (!session) return null;
  if (fields.label != null) session.label = fields.label;
  if (fields.date) session.date = fields.date;
  if (fields.answers) session.answers = fields.answers.slice();
  session.updatedAt = new Date().toISOString();
  return session;
}

function removeSession(id) {
  state.sessions = state.sessions.filter(session => session.id !== id);
  if (state.editingId === id) state.editingId = null;
  if (state.compareA === id) state.compareA = null;
  if (state.compareB === id) state.compareB = null;
  if (state.planFocus === id) state.planFocus = null;
  if (state.planBase === id) state.planBase = null;
  Object.keys(state.plans).forEach(key => {
    if (key.split('::').includes(id)) delete state.plans[key];
  });
}

function snapshotFrom(source, id) {
  if (source === 'draft') {
    if (!CI.complete(state.draftAnswers)) return null;
    const fields = $('#session-label') ? readSaveFields() : { date: CI.seoulToday(), label: '' };
    const editing = sessionById(state.editingId);
    return makeSession({
      label: fields.label || (editing ? editing.label : ''),
      date: fields.error ? (editing ? editing.date : CI.seoulToday()) : fields.date,
      completedAt: editing ? editing.completedAt : new Date().toISOString(),
      answers: state.draftAnswers
    }, editing ? editing.id : undefined);
  }
  return sessionById(id);
}

function saveDraft(andNew, asCopy) {
  const fields = readSaveFields();
  if (fields.error) {
    state.formDraft = fields;
    state.flash = { text: fields.error, type: 'error' };
    render();
    return;
  }
  if (!CI.complete(state.draftAnswers)) {
    state.flash = { text: '21개 문항에 모두 응답한 뒤 저장할 수 있습니다.', type: 'error' };
    render();
    return;
  }
  const editing = !asCopy && state.editingId && sessionById(state.editingId);
  const duplicate = state.sessions.find(session => (!editing || session.id !== editing.id) && CI.sameAnswers(session.answers, state.draftAnswers) && session.label === fields.label && session.date === fields.date);
  if (duplicate && !confirm('같은 이름, 날짜, 응답의 회차가 이미 있습니다. 한 번 더 저장할까요?')) return;
  let saved;
  if (editing) saved = updateSession(editing.id, { label: fields.label, date: fields.date, answers: state.draftAnswers });
  else {
    saved = makeSession({ label: fields.label, date: fields.date, answers: state.draftAnswers, completedAt: new Date().toISOString() });
    state.sessions.push(saved);
    migrateDraftPlans(saved.id);
    state.editingId = saved.id;
  }
  const name = fields.label || '이 진단';
  if (andNew) {
    state.draftAnswers = Array(21).fill(null);
    state.editingId = null;
    state.page = 0;
    saveState();
    state.flash = { text: '「' + name + '」 회차를 저장하고 새 진단을 시작합니다.', type: 'ok' };
    go('diagnose');
    return;
  }
  saveState();
  state.flash = { text: '「' + name + '」 회차를 저장했습니다.', type: 'ok' };
  render();
}

function startNew() {
  const dirty = state.draftAnswers.some(value => value !== null);
  if (dirty && !confirm('작성 중인 진단을 지우고 새로 시작할까요? 이미 저장한 회차는 그대로 둡니다.')) return;
  state.draftAnswers = Array(21).fill(null);
  state.editingId = null;
  state.page = 0;
  saveState();
  state.flash = { text: '새 진단을 시작합니다.', type: 'ok' };
  go('diagnose');
}

function importPayload(text) {
  const parsed = CI.parseImport(String(text || '').replace(/^\uFEFF/, '').trim());
  if (parsed.error) {
    state.flash = { text: parsed.error, type: 'error' };
    render();
    return;
  }
  const fresh = [];
  let skipped = 0;
  parsed.sessions.forEach(item => {
    const date = CI.validDate(item.date) ? item.date : (CI.isoToSeoulDate(item.completedAt) || CI.seoulToday());
    const duplicate = state.sessions.some(session => CI.sameAnswers(session.answers, item.answers) && session.label === item.label && session.date === date);
    if (duplicate) {
      skipped += 1;
      return;
    }
    fresh.push(makeSession({ label: item.label, date, completedAt: item.completedAt, answers: item.answers }));
  });
  if (!fresh.length) {
    state.flash = { text: skipped ? '같은 회차가 이미 저장되어 있습니다.' : '가져올 회차가 없습니다.', type: 'error' };
    render();
    return;
  }
  state.sessions.push(...fresh);
  saveState();
  state.flash = { text: fresh.length + '개 회차를 가져왔습니다.' + (skipped ? ' 같은 회차 ' + skipped + '개는 건너뛰었습니다.' : ''), type: 'ok' };
  go('sessions');
}

function downloadText(filename, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function toCsv(rows) {
  return '\uFEFF' + rows.map(row => row.map(value => '"' + String(value == null ? '' : value).replace(/"/g, '""') + '"').join(',')).join('\r\n');
}

function fileSafe(name) {
  return String(name || '회차').replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 40);
}

function resultCsv(session) {
  const sums = CI.domainScores(session.answers);
  const total = sums.reduce((sum, value) => sum + value, 0);
  return toCsv([
    ['저작권', '김유천(2025)'],
    ['회차', session.label || '이번 진단'],
    ['응답일', CI.formatKoreanDate(session.date)],
    [],
    ['영역', '문항 번호', '문항', '응답', '점수'],
    ...CI.questions.map((question, index) => [CI.domains[Math.floor(index / 3)], index + 1, question, CI.labels[session.answers[index] - 1], session.answers[index]]),
    [],
    ['영역', '영역 점수', '만점', '평균'],
    ...CI.domains.map((domain, index) => [domain, sums[index], 15, CI.averageText(sums[index], 3)]),
    [],
    ['최종 합계', total, 105],
    ['전체 평균', CI.averageText(total, 21), 5]
  ]);
}

function compareCsv() {
  const first = sessionById(state.compareA);
  const second = sessionById(state.compareB);
  if (!first || !second) return;
  const rows = comparisonRows(first.answers, second.answers);
  downloadText('코칭지능_1회차_2회차_비교.csv', toCsv([
    ['저작권', '김유천(2025)'],
    ['1회차', heading(first)],
    ['1회차 응답일', CI.formatKoreanDate(first.date)],
    ['2회차', heading(second)],
    ['2회차 응답일', CI.formatKoreanDate(second.date)],
    [],
    ['영역', '1회차', '2회차', '변화 (2회차-1회차)', '만점'],
    ...rows,
    [],
    ['문항', '1회차', '2회차', '변화 (2회차-1회차)'],
    ...CI.questions.map((question, index) => [`${index + 1}. ${question}`, first.answers[index], second.answers[index], second.answers[index] - first.answers[index]])
  ]), 'text/csv;charset=utf-8');
}

function openCode(sessions) {
  $('#code-text').value = JSON.stringify(CI.exportBundle(sessions), null, 2);
  $('#code-status').textContent = '';
  $('#code-dialog').showModal();
}

function downloadSessions(sessions, filename) {
  downloadText(filename, JSON.stringify(CI.exportBundle(sessions), null, 2), 'application/json;charset=utf-8');
}

function printOpen() {
  document.querySelectorAll('details.include-print').forEach(detail => { detail.open = true; });
  window.print();
}

function nextPage() {
  const page = state.page;
  const missing = page === 6
    ? state.draftAnswers.findIndex(value => value === null)
    : state.draftAnswers.findIndex((value, index) => index >= page * 3 && index < page * 3 + 3 && value === null);
  if (missing !== -1) {
    const next = Math.floor(missing / 3);
    const moved = next !== state.page;
    state.page = next;
    saveState();
    render(moved ? { scroll: true } : undefined);
    const message = $('#message');
    if (message) message.textContent = (missing + 1) + '번 문항에 응답해 주세요. 모든 문항을 완료하면 결과가 나옵니다.';
    const input = $('#q' + missing + ' input');
    if (input) input.focus();
    return;
  }
  if (page === 6) go('result');
  else {
    state.page += 1;
    saveState();
    render({ scroll: true });
  }
}

function onContentClick(event) {
  const button = event.target.closest('[data-action]');
  if (!button || button.disabled) return;
  const action = button.dataset.action;
  const id = button.dataset.id;
  const source = button.dataset.source;
  if (action === 'prev') {
    if (state.page === 0) return;
    state.page -= 1;
    saveState();
    render({ scroll: true });
  } else if (action === 'next') nextPage();
  else if (action === 'goto') go(button.dataset.view);
  else if (action === 'save') saveDraft(false, false);
  else if (action === 'save-new') saveDraft(true, false);
  else if (action === 'save-copy') saveDraft(false, true);
  else if (action === 'save-meta') {
    const fields = readSaveFields();
    if (fields.error) {
      state.formDraft = fields;
      state.flash = { text: fields.error, type: 'error' };
      render();
      return;
    }
    updateSession(id, fields);
    saveState();
    state.flash = { text: '이름과 날짜를 저장했습니다.', type: 'ok' };
    render();
  } else if (action === 'edit') {
    const session = source === 'session' ? sessionById(id) : null;
    if (session) {
      state.draftAnswers = session.answers.slice();
      state.editingId = session.id;
    }
    state.page = 0;
    saveState();
    go('diagnose');
  } else if (action === 'open-session') go('session-' + id);
  else if (action === 'delete') {
    const session = sessionById(id);
    if (!session) return;
    if (!confirm('「' + heading(session) + '」 회차를 삭제할까요? 이 브라우저에서만 지워집니다.')) return;
    removeSession(id);
    saveState();
    state.flash = { text: '회차를 삭제했습니다.', type: 'ok' };
    if (state.view === 'session') go('sessions');
    else render();
  } else if (action === 'csv') {
    const session = snapshotFrom(source, id);
    if (!session) return;
    downloadText('코칭지능_' + fileSafe(session.label || '진단') + '_진단결과.csv', resultCsv(session), 'text/csv;charset=utf-8');
  } else if (action === 'json' || action === 'code') {
    const session = snapshotFrom(source, id);
    if (!session) return;
    if (action === 'json') downloadSessions([session], '코칭지능_' + fileSafe(session.label || '진단') + '_' + session.date + '.json');
    else openCode([session]);
  } else if (action === 'print') printOpen();
  else if (action === 'compare-csv') compareCsv();
  else if (action === 'swap') {
    const hold = state.compareA;
    state.compareA = state.compareB;
    state.compareB = hold;
    saveState();
    render();
  } else if (action === 'open-plan') {
    if (source === 'draft') {
      state.planFocus = 'draft';
      state.planBase = null;
    } else {
      state.planFocus = id;
      state.planBase = state.compareB === id ? state.compareA : null;
    }
    saveState();
    go('plan');
  } else if (action === 'open-plan-pair') {
    state.planFocus = state.compareB;
    state.planBase = state.compareA;
    saveState();
    go('plan');
  } else if (action === 'import-text') importPayload($('#import-text') ? $('#import-text').value : '');
  else if (action === 'export-all') {
    if (!state.sessions.length) return;
    downloadSessions(chrono(), '코칭지능_전체회차.json');
  }
}

function onContentChange(event) {
  const target = event.target;
  if (target.name && target.name.charAt(0) === 'q') {
    const index = Number(target.name.slice(1));
    state.draftAnswers[index] = Number(target.value);
    saveState();
    renderAside();
    renderRounds();
    const message = $('#message');
    if (message) message.textContent = '';
    return;
  }
  if (target.id === 'pick-a' || target.id === 'pick-b') {
    const pickA = $('#pick-a');
    const pickB = $('#pick-b');
    state.compareA = pickA && pickA.value ? pickA.value : null;
    state.compareB = pickB && pickB.value ? pickB.value : null;
    if (state.compareA && state.compareA === state.compareB) state.compareB = null;
    saveState();
    render();
    return;
  }
  if (target.id === 'plan-focus' || target.id === 'plan-base') {
    const focus = $('#plan-focus');
    const base = $('#plan-base');
    state.planFocus = focus && focus.value ? focus.value : null;
    state.planBase = base && base.value ? base.value : null;
    if (state.planBase === state.planFocus) state.planBase = null;
    saveState();
    render();
    return;
  }
  if (target.id === 'import-file' && target.files && target.files[0]) {
    const file = target.files[0];
    const reader = new FileReader();
    reader.onload = () => importPayload(String(reader.result || ''));
    reader.readAsText(file);
    target.value = '';
  }
}

function onContentInput(event) {
  if (event.target.id === 'plan-text') {
    state.plans[planStorageKey()] = event.target.value.slice(0, 5000);
    const print = $('#plan-print');
    if (print) print.textContent = event.target.value.trim() || '작성한 실행 계획이 없습니다.';
    saveState();
  } else if (event.target.id === 'student-name') {
    state.studentName = event.target.value.slice(0, 40);
    const print = $('#student-print');
    if (print) print.textContent = state.studentName.trim();
    saveState();
  }
}

function bindGlobal() {
  $('#content').addEventListener('click', onContentClick);
  $('#content').addEventListener('change', onContentChange);
  $('#content').addEventListener('input', onContentInput);
  $('#rounds').addEventListener('click', event => {
    const button = event.target.closest('[data-nav]');
    if (!button) return;
    if (button.dataset.nav === 'new') startNew();
    else go(button.dataset.nav);
  });
  $('#domains').addEventListener('click', event => {
    const button = event.target.closest('[data-page]');
    if (!button) return;
    state.page = Number(button.dataset.page);
    saveState();
    if (location.hash !== '#diagnose') location.hash = '#diagnose';
    else render({ scroll: true });
  });
  $('#reset').addEventListener('click', () => {
    if (!confirm('작성 중인 진단 응답을 삭제하고 다시 시작할까요? 저장된 회차는 유지됩니다.')) return;
    state.draftAnswers = Array(21).fill(null);
    state.editingId = null;
    state.page = 0;
    saveState();
    state.flash = { text: '작성 중인 진단을 지웠습니다.', type: 'ok' };
    go('diagnose');
  });
  $('#code-copy').addEventListener('click', async () => {
    const text = $('#code-text').value;
    try {
      await navigator.clipboard.writeText(text);
      $('#code-status').textContent = '복사했습니다.';
    } catch (error) {
      $('#code-text').focus();
      $('#code-text').select();
      $('#code-status').textContent = '자동 복사가 막혀 있습니다. 코드를 길게 눌러 선택해 주세요.';
    }
  });
  window.addEventListener('hashchange', () => {
    applyHash();
    render({ scroll: true });
  });
}

loadState();
bindGlobal();
if (!location.hash) history.replaceState(null, '', '#diagnose');
applyHash();
render();
