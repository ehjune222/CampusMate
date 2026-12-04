// 공통 DOM 선택 및 날짜 처리
// ── 공통 도구: DOM 요소 선택, 날짜 변환, 문자열 처리 ──
const $ = s => document.querySelector(s), $$ = s => Array.from(document.querySelectorAll(s));
const dateISO = d => {
    let x = new Date(d);
    return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
};
const shift = n => {
    let d = new Date();
    d.setDate(d.getDate() + n);
    return dateISO(d);
};
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now() + Math.random();
// 과목명에서 첫 번째 밑줄(_)부터 끝까지 제거합니다.
// 예: "기초웹프로그래밍_03" → "기초웹프로그래밍"
// 과목명 안의 숫자는 유지하되 밑줄 뒤의 모든 문자는 제거합니다.
function cleanSubjectName(value) {
    return String(value || '').trim().replace(/_.*$/, '').trim();
}
// ── 사용자 학습 데이터: 최초 실행 시 빈 목록 ──
// 저장된 데이터가 있으면 아래의 로컬 저장소에서 불러옵니다.
const courses = [];
let tasks = [];
let notices = [];
let events = [];
// 2차 발표 기능: 브라우저에만 저장하는 시간표/과제/일정/알림 상태 (학교 e-Class에 접속하지 않습니다)
// ── 학습 데이터 상태: 시간표·과제·일정·알림의 로컬 저장 ──
const CM_STORAGE_KEY = 'campus-mate-presentation2-v1';
const daysKo = ['월', '화', '수', '목', '금'];
// 과목별로 구분하기 쉬운 색상. 같은 과목은 요일이 달라도 같은 색을 사용한다.
const SUBJECT_COLORS = [
    '#507BEF', '#E58A45', '#24A58B', '#A06BD5', '#D05C82',
    '#5B99AE', '#B29A34', '#806CE5', '#D16B56', '#428E63',
    '#B05DAD', '#6584A8'
];
const DEFAULT_SUBJECT_COLOR = '#5b8def';
function nextSubjectColor() {
    const used = new Set(courses.map(c => String(c.color || '').toLowerCase()));
    return SUBJECT_COLORS.find(color => !used.has(color.toLowerCase()))
        || SUBJECT_COLORS[courses.length % SUBJECT_COLORS.length];
}
function ensureSubject(name) {
    const cleaned = cleanSubjectName(name);
    let subject = courses.find(c => c.name === cleaned);
    if (!subject && cleaned) {
        subject = { name: cleaned, color: nextSubjectColor() };
        courses.push(subject);
    }
    return subject;
}
function syncSubjectClassColors(name) {
    const subject = courses.find(c => c.name === name);
    if (subject)
        timetableClasses.forEach(c => {
            if (c.name === name)
                c.color = subject.color;
        });
}
let timetableClasses = [];
let readNotifications = {};
let sidebarCollapsed = false;
try {
    const store = JSON.parse(localStorage.getItem(CM_STORAGE_KEY));
    if (store && store.version === 1) {
        if (Array.isArray(store.tasks))
            tasks = store.tasks.filter(t => t && typeof t.name === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(t.due || '')).map(t => ({ id: Number(t.id) || uid(), name: t.name, course: String(t.course || '기타'), type: t.type === '시험' ? '시험' : '과제', due: t.due, done: !!t.done, archived: !!t.archived }));
        if (Array.isArray(store.notices))
            notices = store.notices.filter(n => n && typeof n.title === 'string' && typeof n.type === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(n.date || '')).map(n => ({ title: n.title, type: n.type, date: n.date, body: String(n.body || ''), course: String(n.course || ''), category: String(n.category || ''), id: String(n.id || uid()), read: !!n.read, archived: !!n.archived }));
        if (Array.isArray(store.events))
            events = store.events.filter(e => e && typeof e.title === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(e.date || '')).map(e => ({ id: String(e.id || uid()), date: e.date, title: e.title, kind: e.kind === 'academic' ? 'academic' : (e.kind === 'personal' ? 'personal' : 'sample'), end: /^\d{4}-\d{2}-\d{2}$/.test(e.end || '') && e.end >= e.date ? e.end : e.date, department: String(e.department || '') }));
        if (Array.isArray(store.courses)) {
            courses.splice(0, courses.length, ...store.courses.filter(c => c && typeof c.name === 'string').map(c => ({ name: c.name, color: c.color || '#5b8def' })));
        }
        if (Array.isArray(store.timetable))
            timetableClasses = store.timetable.filter(c => c && typeof c.name === 'string' && Number.isInteger(c.day) && c.day >= 0 && c.day <= 4 && /^\d{2}:\d{2}$/.test(c.start || '') && /^\d{2}:\d{2}$/.test(c.end || ''));
        if (store.readNotifications && typeof store.readNotifications === 'object' && !Array.isArray(store.readNotifications))
            readNotifications = store.readNotifications;
        sidebarCollapsed = !!store.sidebarCollapsed;
    }
}
catch (e) {
    console.warn('학습 데이터 불러오기 실패', e);
}
// 이전 버전에서 저장한 분반 표기도 동일한 이름으로 정리합니다.
// 과제·게시물·시간표 참조도 함께 바꿔 기존 연결을 유지합니다.
for (const task of tasks)
    task.course = cleanSubjectName(task.course);
for (const notice of notices) {
    notice.course = cleanSubjectName(notice.course);
    notice.body = notice.body.replace(/^과목:\s*(.+)$/m, (_, name) => `과목: ${cleanSubjectName(name)}`);
}
for (const item of timetableClasses)
    item.name = cleanSubjectName(item.name);
const uniqueSubjects = new Map();
for (const course of courses) {
    const name = cleanSubjectName(course.name);
    if (name && !uniqueSubjects.has(name))
        uniqueSubjects.set(name, { ...course, name });
}
courses.splice(0, courses.length, ...uniqueSubjects.values());
// 과거 버전에서 모두 같은 기본 파란색으로 저장된 과목을 자동으로 서로 다른 색으로 변경한다.
for (const course of courses) {
    if (!course.color || course.color.toLowerCase() === DEFAULT_SUBJECT_COLOR) {
        // 자기 자신의 기존 색을 제외해야 새로운 팔레트를 순서대로 선택할 수 있다.
        course.color = nextSubjectColor();
    }
}
for (const lesson of timetableClasses) {
    const subject = ensureSubject(lesson.name);
    if (subject)
        lesson.color = subject.color;
}
// ── 학습 데이터 저장 ──
function saveCM() {
    try {
        localStorage.setItem(CM_STORAGE_KEY, JSON.stringify({ version: 1, tasks, events, courses, notices, timetable: timetableClasses, readNotifications, sidebarCollapsed }));
    }
    catch (e) {
        console.warn('학습 데이터 저장 실패', e);
    }
}
// ── 시간표: 시간 계산과 중복 검사 ──
function minutes(hhmm) {
    const [h, m] = hhmm.split(':').map(Number);
    return h * 60 + m;
}
function overlaps(candidate, exceptId) {
    return timetableClasses.some(c => String(c.id) !== String(exceptId) && c.day === candidate.day && minutes(candidate.start) < minutes(c.end) && minutes(c.start) < minutes(candidate.end));
}
// ── 시간표: 수업 등록·수정 팝업 ──
function classModal(id) {
    const old = timetableClasses.find(c => String(c.id) === String(id));
    const c = old || { name: '', day: 0, start: '09:00', end: '10:30', room: '', color: nextSubjectColor() };
    openModal(old ? '수업 수정' : '새 수업 등록', `<div class="formrow">
    <label>과목명<input class="field" name="name" required value="${esc(c.name)}" placeholder="과목명"></label>
    <label>요일<select class="field" name="day">${daysKo.map((d, i) => `<option value="${i}" ${i === c.day ? 'selected' : ''}>${d}요일</option>`).join('')}</select></label>
    <label>시작 시간<input class="field" name="start" type="time" required value="${esc(c.start)}"></label>
    <label>종료 시간<input class="field" name="end" type="time" required value="${esc(c.end)}"></label>
    <label>강의실<input class="field" name="room" value="${esc(c.room || '')}" placeholder="예: 공학관 301"></label>
    <label>표시 색상<input class="field" name="color" type="color" value="${esc(c.color || '#5b8def')}"></label>
    </div><p class="note">수업 시간이 겹치면 등록되지 않습니다.</p>`, f => {
        const next = { id: old ? old.id : uid(), name: cleanSubjectName(f.get('name')), day: Number(f.get('day')), start: String(f.get('start')), end: String(f.get('end')), room: String(f.get('room')).trim(), color: String(f.get('color')) };
        if (!next.name || minutes(next.start) >= minutes(next.end)) {
            alert('수업 시작·종료 시간을 확인해주세요.');
            return false;
        }
        if (overlaps(next, old?.id)) {
            alert('같은 요일에 이미 등록된 수업과 시간이 겹칩니다.');
            return false;
        }
        if (old)
            Object.assign(old, next);
        else
            timetableClasses.push(next);
        const subject = ensureSubject(next.name);
        subject.color = next.color;
        syncSubjectClassColors(next.name);
        renderAll();
    });
}
// 상세 목록에서 선택된 요일. 시간표 블록과 실제 수업 데이터는 변경하지 않는다.
let timetableDetailDay = (() => {
    const day = new Date().getDay();
    return day >= 1 && day <= 5 ? String(day - 1) : 'all';
})();
// 대시보드와 시간표 탭에서 동일한 과목별 수업 목록을 사용합니다.
// 같은 과목은 하나로 묶고 요일별 수업은 각각 유지합니다.
function groupedClassMarkup() {
    // 등록한 수업은 수업 시간 단위가 아니라 과목 단위로 묶어 표시한다.
    // 각 요일·시간은 별도 세션으로 남겨 개별 수정/삭제할 수 있다.
    const groups = new Map();
    for (const c of timetableClasses) {
        const name = cleanSubjectName(c.name);
        if (!groups.has(name))
            groups.set(name, []);
        groups.get(name).push(c);
    }
    return groups.size ? [...groups.entries()].sort((a, b) => a[0].localeCompare(b[0], 'ko')).map(([name, sessions]) => {
        sessions.sort((a, b) => a.day - b.day || a.start.localeCompare(b.start));
        const color = sessions[0].color || '#5b8def';
        return `<div class="subject-class-group">
          <div class="subject-class-heading"><span class="class-color" style="background:${esc(color)}"></span><strong>${esc(name)}</strong><small>주 ${sessions.length}회 수업</small></div>
          <div class="subject-class-sessions">${sessions.map(c => `<div class="subject-class-session">
            <div class="class-meta"><small>${esc(daysKo[c.day])}요일 ${esc(c.start)}–${esc(c.end)} ${esc(c.room || '')}</small></div>
            <button class="btn" type="button" data-class-edit="${esc(c.id)}" aria-label="${esc(name)} ${esc(daysKo[c.day])}요일 수업 수정">수정</button>
            <button class="iconbtn" type="button" data-class-remove="${esc(c.id)}" title="해당 수업 시간 삭제" aria-label="${esc(name)} ${esc(daysKo[c.day])}요일 수업 삭제">×</button>
          </div>`).join('')}</div>
        </div>`;
    }).join('') : '<div class="empty">등록된 수업이 없습니다.</div>';
}
// ── 시간표: 주간 보드와 상세 시간 목록 생성 ──
function timetableMarkup(compact = false) {
    // 요일별 수업 블록은 분 단위 위치로 배치하고, 오른쪽에 정확한 시각을 별도 표기한다.
    const active = timetableClasses.filter(c => c && c.day >= 0 && c.day < 5 && minutes(c.end) > minutes(c.start));
    const earliest = active.length ? Math.min(...active.map(c => minutes(c.start))) : 9 * 60;
    const latest = active.length ? Math.max(...active.map(c => minutes(c.end))) : 18 * 60;
    const start = Math.min(9 * 60, Math.floor(earliest / 60) * 60);
    const end = Math.max(18 * 60, Math.ceil(latest / 60) * 60);
    const duration = end - start;
    const hourCount = duration / 60;
    const currentDay = (new Date().getDay() + 6) % 7;
    let board = `<div class="weekly-board ${compact ? 'compact' : ''}" style="--line-h:${100 / hourCount}%">`;
    board += '<div class="week-corner">시간</div>';
    board += daysKo.map((d, idx) => `<div class="week-day ${idx === currentDay ? 'today' : ''}" style="grid-column:${idx + 2}">${d}</div>`).join('');
    board += '<div class="week-timeaxis">';
    for (let h = 0; h <= hourCount; h++) {
        const label = String(start / 60 + h).padStart(2, '0');
        const top = h === 0 ? '9px' : h === hourCount ? 'calc(100% - 9px)' : `${100 * h / hourCount}%`;
        board += `<span class="week-tick" style="top:${top}">${label}</span>`;
    }
    board += '</div>';
    for (let day = 0; day < 5; day++) {
        board += `<div class="week-lane" style="grid-column:${day + 2}">`;
        active.filter(c => c.day === day).sort((a, b) => minutes(a.start) - minutes(b.start)).forEach(c => {
            const top = (minutes(c.start) - start) / duration * 100;
            const height = (minutes(c.end) - minutes(c.start)) / duration * 100;
            const short = (minutes(c.end) - minutes(c.start)) < 45;
            board += `<div class="week-event ${short ? 'is-short' : ''}" role="button" tabindex="0" data-class-edit="${esc(c.id)}" aria-label="${esc(c.name)} 수업 수정" style="top:${top}%;height:${height}%;--course-color:${esc(c.color || '#5b8def')}" title="${esc(c.name)} · ${esc(c.start)}~${esc(c.end)} · ${esc(c.room || '강의실 미입력')} (클릭하여 수정)">`;
            board += `<strong>${esc(c.name)}</strong><small>${esc(c.room || '강의실 미입력')}</small></div>`;
        });
        board += '</div>';
    }
    board += '</div>';
    const detailEntries = (!compact && timetableDetailDay !== 'all')
        ? active.filter(c => c.day === Number(timetableDetailDay)) : active;
    const ordered = detailEntries.slice().sort((a, b) => a.day - b.day || minutes(a.start) - minutes(b.start));
    const rows = ordered.length ? ordered.map(c => `<div class="time-detail-item">
      <span class="time-detail-color" style="background:${esc(c.color || '#5b8def')}"></span>
      <div class="time-detail-info"><strong>${esc(c.name)}</strong><span>${esc(daysKo[c.day])}요일 · ${esc(c.room || '강의실 미입력')}</span><b>${esc(c.start)} – ${esc(c.end)}</b></div>
    </div>`).join('') : '<p class="time-detail-empty">해당 요일에 등록된 수업이 없습니다.</p>';
    const dayFilters = compact ? '' : `<div class="time-day-filters" role="group" aria-label="상세 수업 요일 선택">
      ${[...daysKo.map((day, i) => [String(i), day + '요일']), ['all', '전체']].map(([value, label]) => `<button type="button" class="time-day-filter ${String(timetableDetailDay) === value ? 'active' : ''}" data-time-detail-day="${value}" aria-pressed="${String(timetableDetailDay) === value}">${label}</button>`).join('')}
    </div>`;
    // 대시보드에서는 시간표 탭의 '등록한 수업'과 동일하게 과목별로 묶어서 출력합니다.
    const detailContent = compact
        ? `<div class="time-detail-list dashboard-class-groups">${groupedClassMarkup()}</div>`
        : `${dayFilters}<div class="time-detail-list">${rows}</div>`;
    return `<div class="timetable-layout ${compact ? 'compact' : ''}">
     <div class="timetable-graphic">${board}</div>
     <div class="timetable-details"><div class="time-detail-heading">수업 시간 <span>${compact ? '과목별 · 요일별 수업' : '정확한 시작 · 종료'}</span></div>${detailContent}</div>
   </div>`;
}
// ── 시간표: 화면 출력·수정·삭제 이벤트 ──
function renderTimetables() {
    $('#dashboard-timetable').innerHTML = timetableMarkup(true);
    $('#full-timetable').innerHTML = timetableMarkup(false);
    const currentDay = (new Date().getDay() + 6) % 7;
    $('#class-list').innerHTML = groupedClassMarkup();
    // 전체 시간표의 필터 클릭은 상세 목록만 다시 그린다.
    $$('#full-timetable [data-time-detail-day]').forEach(b => b.onclick = () => {
        timetableDetailDay = b.dataset.timeDetailDay;
        renderTimetables();
    });
    $$('[data-class-edit]').forEach(b => {
        b.onclick = () => classModal(b.dataset.classEdit);
        if (b.classList.contains('week-event')) {
            b.onkeydown = e => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    classModal(b.dataset.classEdit);
                }
            };
        }
    });
    $$('[data-class-remove]').forEach(b => b.onclick = () => {
        timetableClasses = timetableClasses.filter(c => String(c.id) !== b.dataset.classRemove);
        renderAll();
    });
    renderAdaptiveWidgets();
}
// ── 학습 알림: 마감일 확인 및 읽음 상태 ──
function notificationItems() {
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    return tasks.filter(t => !t.archived && !t.done).map(t => {
        const days = Math.round((new Date(t.due + 'T00:00:00') - now) / 86400000);
        return { ...t, days, key: String(t.id) + '|' + t.due };
    }).filter(t => t.days <= 3).sort((a, b) => a.days - b.days || a.due.localeCompare(b.due));
}
function renderNotifications() {
    const items = notificationItems();
    const unread = items.filter(t => !readNotifications[t.key]).length;
    $('#notify-badge').textContent = unread;
    const markup = items.length ? items.map(t => {
        const label = t.days < 0 ? '기한 초과' : t.days === 0 ? '오늘 마감' : t.days === 1 ? '내일 마감' : `${t.days}일 전`;
        return `<div class="notify-item ${readNotifications[t.key] ? 'is-read' : ''}"><span class="notify-dot"></span><div><b>${esc(t.name)}</b><small>${esc(t.course)} · ${esc(t.due)} · ${label}</small></div><button class="btn" data-notify-read="${esc(t.key)}">${readNotifications[t.key] ? '다시 알림 표시' : '읽음 처리'}</button></div>`;
    }).join('') : '<div class="empty">현재 마감이 임박한 과제가 없습니다.</div>';
    $('#notify-popover-list').innerHTML = markup;
    $$('[data-notify-read]').forEach(b => b.onclick = () => {
        const key = b.dataset.notifyRead;
        readNotifications[key] = !readNotifications[key];
        saveCM();
        renderNotifications();
    });
    $('#notify-top').setAttribute('aria-expanded', $('#notify-popover').classList.contains('open') ? 'true' : 'false');
}
// ── 사이드바: 접힘 상태 반영 ──
function sidebarState() {
    document.body.classList.toggle('sidebar-collapsed', sidebarCollapsed);
    $('#sidebar-toggle').setAttribute('aria-label', sidebarCollapsed ? '메뉴 펼치기' : '메뉴 접기');
    $('#sidebar-toggle').title = sidebarCollapsed ? '메뉴 펼치기' : '메뉴 접기';
}
// 성적 데이터는 학기별로 관리하고, 브라우저에만 저장합니다.
// 학점 계산 및 브라우저 저장
// ── 학점 데이터: 학기별 성적 및 브라우저 저장 ──
const GRADE_STORAGE_KEY = 'campus-mate-semester-grades-v1';
function campusStorageKeys() {
    return [CM_STORAGE_KEY, GRADE_STORAGE_KEY, 'campus-mate-dashboard-widgets-v2'];
}
const GRADE_POINTS = { 'A+': 4.5, 'A0': 4, 'B+': 3.5, 'B0': 3, 'C+': 2.5, 'C0': 2, 'D+': 1.5, 'D0': 1, 'F': 0 };
const GRADE_OPTIONS = ['', 'A+', 'A0', 'B+', 'B0', 'C+', 'C0', 'D+', 'D0', 'F', 'P', 'NP'];
const initialSemester = `${new Date().getFullYear()}-${new Date().getMonth() < 6 ? 1 : 2}`;
let semesterGrades = {};
try {
    const saved = JSON.parse(localStorage.getItem(GRADE_STORAGE_KEY));
    if (saved && typeof saved === 'object' && !Array.isArray(saved)) {
        for (const [term, rows] of Object.entries(saved)) {
            if (/^\d{4}-[12]$/.test(term) && Array.isArray(rows)) {
                semesterGrades[term] = rows.filter(r => r && typeof r === 'object').map(r => ({
                    id: String(r.id || uid()), name: String(r.name || ''),
                    credit: Number(r.credit) || 0, grade: GRADE_OPTIONS.includes(r.grade) ? r.grade : ''
                }));
            }
        }
    }
}
catch (error) {
    console.warn('학점 데이터 불러오기 실패:', error);
}
if (!Object.keys(semesterGrades).length) {
    // 학기만 생성하며 예시 성적은 자동으로 넣지 않습니다.
    semesterGrades[initialSemester] = [];
}
let activeSemester = Object.keys(semesterGrades).includes(initialSemester) ? initialSemester : Object.keys(semesterGrades).sort().reverse()[0];
function saveSemesterGrades() {
    try {
        localStorage.setItem(GRADE_STORAGE_KEY, JSON.stringify(semesterGrades));
    }
    catch (error) {
        console.warn('학점 저장 실패:', error);
    }
}
function semesterResult(rows) {
    const counted = rows.filter(r => Object.hasOwn(GRADE_POINTS, r.grade) && Number.isFinite(Number(r.credit)) && Number(r.credit) > 0);
    const credits = counted.reduce((s, r) => s + Number(r.credit), 0);
    const points = counted.reduce((s, r) => s + Number(r.credit) * GRADE_POINTS[r.grade], 0);
    return { credits, points, gpa: credits ? (points / credits).toFixed(2) : '0.00' };
}
function semesterLabel(key) {
    const [year, term] = key.split('-');
    return `${year}학년도 ${term}학기`;
}
let mode = 'week', calDate = new Date(), selected = dateISO(new Date()), formHandler = null;
let calendarViewFilter = 'all';
let coursePeriod = 'week';
// 페이지 이동 및 테마 변경
// ── 페이지 이동 및 메뉴 설정 ──
function page(p) {
    const editButton = $('#widget-edit');
    if (editButton) {
        if (p !== 'overview' && editButton.getAttribute('aria-pressed') === 'true')
            editButton.click();
        editButton.hidden = p !== 'overview';
    }
    $$('.view').forEach(e => e.classList.toggle('active', e.id === p));
    $$('.nav button').forEach(e => e.classList.toggle('active', e.dataset.page === p));
    const names = { overview: '대시보드', notices: '공지사항 / Notices', calendar: '학사 달력 / Calendar', courses: '과제 관리 / Assignments', grades: '학점 계산기 / Grades', timetable: '주간 시간표 / Timetable', paste: 'e-Class 정보 붙여넣기 / Import' };
    $('#page-title').textContent = names[p];
    renderAll();
    window.scrollTo(0, 0);
}
$$('.nav button').forEach(b => b.onclick = () => page(b.dataset.page));
// 밝은 배경 유지: 작동하지 않던 테마 버튼은 제거합니다.
// 현재 출처의 localStorage 전체 백업 (데이터 삭제 전 파일 보관)
document.addEventListener('click', event => {
    if (!event.target.closest('#cache-backup'))
        return;
    event.preventDefault();
    try {
        const backup = {};
        for (const key of campusStorageKeys()) {
            const value = localStorage.getItem(key);
            if (value !== null)
                backup[key] = value;
        }
        const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = 'campus-mate-backup-' + dateISO(new Date()) + '.json';
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
    catch (error) {
        console.error(error);
        alert('데이터 백업 파일을 만들지 못했습니다.');
    }
});
// 동적으로 생성되거나 교체된 버튼에도 적용되도록 문서에 클릭 이벤트를 연결합니다.
// 현재 웹페이지의 localStorage 데이터를 삭제합니다. 삭제 전 사용자 확인이 필요합니다.
document.addEventListener('click', event => {
    const button = event.target.closest('#cache-clear');
    if (!button)
        return;
    event.preventDefault();
    if (!confirm('이 사이트에 저장된 과목·과제·시간표·공지사항·성적 정보를 모두 삭제하시겠습니까?\n삭제된 데이터는 복구할 수 없습니다.'))
        return;
    try {
        for (const key of campusStorageKeys())
            localStorage.removeItem(key);
        location.reload();
    }
    catch (error) {
        console.error('저장 데이터 삭제 실패:', error);
        alert('저장 데이터 삭제에 실패했습니다. 브라우저의 저장소 설정을 확인해 주세요.');
    }
});
function weekDue(t) {
    let d = new Date(t.due + 'T00:00:00'), now = new Date();
    now.setHours(0, 0, 0, 0);
    let days = (d - now) / 86400000;
    return days >= 0 && days <= 7;
}
function status(t) {
    if (t.done)
        return ['완료', 'done'];
    const dd = Math.round((new Date(t.due + 'T00:00:00') - new Date().setHours(0, 0, 0, 0)) / 86400000);
    if (dd < 0)
        return ['기한 초과', 'danger'];
    if (dd === 0)
        return ['오늘', 'soon'];
    if (dd === 1)
        return ['내일', 'soon'];
    if (dd <= 7)
        return ['이번 주', 'soon'];
    return ['예정', ''];
}
// 대시보드 및 과제 표시
// ── 대시보드: 과제 완료율·다가오는 일정 ──
function renderOverview() {
    const scope = tasks.filter(t => inProgressPeriod(t, mode));
    const completed = scope.filter(t => t.done).length;
    const percentage = scope.length ? Math.round(completed / scope.length * 100) : 0;
    $('#progress-num').textContent = percentage + '%';
    const ring = $('#progress-num').closest('.ring');
    ring.style.setProperty('--done-angle', percentage * 3.6 + 'deg');
    $('#progress-detail').textContent = completed + ' / ' + scope.length + ' 완료';
    renderTodaySummary();
    $('#progress-label').textContent = ({ week: '이번 주 마감 과제·시험', month: '이번 달 마감 과제·시험', all: '전체 과제·시험' })[mode];
    const periodTasks = tasks.filter(t => inProgressPeriod(t, coursePeriod) && t.type !== '시험');
    let courseHtml = '';
    for (const course of courses) {
        let total = 0, done = 0;
        for (const task of periodTasks)
            if (task.course === course.name) {
                total++;
                if (task.done)
                    done++;
            }
        const percent = total ? Math.round(done / total * 100) : 0;
        courseHtml += `<div class="course"><div class="course-line"><span title="${esc(course.name)}">${esc(course.name)}</span><small>${total ? percent + '%' : '—'}</small></div><div class="meter"><i style="width:${percent}%"></i></div><div class="course-caption">${total ? done + '/' + total + '개 완료' : '해당 기간 과제 없음'}</div></div>`;
    }
    $('#course-progress').innerHTML = courseHtml || '<div class="empty">등록된 수강 과목이 없습니다.</div>';
    const todayISO = dateISO(new Date());
    const upcomingItems = [
        ...events.filter(e => (e.end || e.date) >= todayISO).map(e => ({ date: e.date < todayISO ? todayISO : e.date, originalDate: e.date, end: e.end || e.date, title: e.title, kind: e.kind === 'academic' ? '학사일정' : '개인 일정', course: '' })),
        ...tasks.filter(t => !t.archived && !t.done).map(t => ({ date: t.due, title: t.name, kind: t.type === '시험' ? '시험' : '과제', course: t.course }))
    ].sort((a, b) => a.date.localeCompare(b.date) || Number(!a.course) - Number(!b.course) || a.title.localeCompare(b.title));
    $('#upcoming').innerHTML = upcomingItems.length
        ? upcomingItems.map(e => `<div class="exam agenda-row ${e.kind === '학사일정' ? 'agenda-academic' : e.kind === '개인 일정' ? 'agenda-personal' : e.kind === '시험' ? 'agenda-exam' : 'agenda-task'} ${e.course && e.date <= shift(3) ? 'agenda-urgent' : ''}"><div class="exam-main"><b title="${esc(e.title)}">${esc(e.title)}</b><div class="agenda-meta">${esc(e.kind)}${e.course ? ' · ' + esc(e.course) : ''}</div></div><span class="tag agenda-date">${e.course && e.date < todayISO ? '기한 초과' : e.course && e.date === todayISO ? '오늘' : e.course && e.date <= shift(3) ? 'D-' + Math.round((new Date(e.date + 'T00:00:00') - new Date(todayISO + 'T00:00:00')) / 86400000) : e.originalDate && e.originalDate < todayISO ? '진행 중' : esc(e.date.slice(5).replace('-', '.'))}</span></div>`).join('')
        : '<div class="empty">예정된 일정이 없습니다.</div>';
    let filter = $('#assignment-filter').value;
    let needle = $('#assignment-search').value.toLowerCase();
    let shown = tasks.filter(t => !t.archived && (!t.done || $('#show-completed').checked) && (!$('#exams-only').checked || t.type === '시험') && (filter === 'all' || t.course === filter) && (t.name + ' ' + t.course).toLowerCase().includes(needle)).sort((a, b) => a.due.localeCompare(b.due));
    $('#assignment-body').innerHTML = shown.length ? shown.map(t => {
        let [label, cls] = status(t);
        return `<tr><td><span class="pill ${cls}">${label}</span></td><td>${esc(t.due.slice(5))}</td><td>${esc(t.name)}</td><td>${esc(t.type)}</td><td><i class="dot"></i>${esc(t.course)}</td><td><button class="btn" title="과제 수정" data-edit="${t.id}">수정</button> <button class="iconbtn" title="삭제" data-remove="${t.id}">×</button> <input type="checkbox" title="완료" data-done="${t.id}" ${t.done ? 'checked' : ''}></td></tr>`;
    }).join('') : '<tr><td colspan="6" class="empty">조건에 맞는 과제가 없습니다.</td></tr>';
    $$('[data-remove]').forEach(b => b.onclick = () => {
        deleteTask(Number(b.dataset.remove));
    });
    $$('[data-done]').forEach(b => b.onchange = () => {
        let t = tasks.find(t => t.id === Number(b.dataset.done));
        if (t)
            t.done = b.checked;
        renderAll();
    });
    $$('[data-edit]').forEach(b => b.onclick = () => editTask(Number(b.dataset.edit)));
    renderAdaptiveWidgets();
}
// 공지 검색과 분류
// ── 공지사항: 검색·분류·상세 보기 ──
function renderNotices() {
    const query = $('#notice-search').value.trim().toLowerCase();
    const type = $('#notice-filter').value;
    const courseSelect = $('#notice-course');
    const oldCourse = courseSelect.value;
    const readFilter = $('#notice-read-filter').value;
    courseSelect.innerHTML = '<option value="all">전체 과목</option>' +
        courses.map(c => `<option value="${esc(c.name)}">${esc(c.name)}</option>`).join('');
    if ([...courseSelect.options].some(o => o.value === oldCourse))
        courseSelect.value = oldCourse;
    const filtered = notices.filter(n => {
        const name = noticeCourseName(n);
        return archiveMatches(n, $('#notice-archive').value) && (type === '전체' || n.type === type)
            && (courseSelect.value === 'all' || name === courseSelect.value)
            && (readFilter === 'all' || (readFilter === 'unread' ? !n.read : !!n.read))
            && (n.title + ' ' + name + ' ' + (n.category || '')).toLowerCase().includes(query);
    });
    const unreadCount = notices.filter(n => !n.archived && !n.read).length;
    $('#notice-unread-count').textContent = `읽지 않음 ${unreadCount}건`;
    $('#notice-list').innerHTML = filtered.length ? filtered.map(n => {
        const id = String(n.id);
        const detail = [n.type, noticeCourseName(n), n.category, n.date].filter(Boolean).join(' · ');
        return `<div class="item notice-entry ${n.read ? 'notice-read' : ''}">
            <button type="button" class="notice-open" data-notice-open="${esc(id)}">
              <span><b>${n.read ? '' : '<span class="unread-dot" aria-label="읽지 않음"></span>'}${esc(n.title)}</b><p class="notice-meta">${esc(detail)}</p></span>
              <span aria-hidden="true">›</span>
            </button>
            <div class="notice-actions">
              <button type="button" class="btn" data-notice-toggle="${esc(id)}">${n.read ? '안 읽음' : '읽음'}</button>
              <button type="button" class="btn" data-notice-archive="${esc(id)}" ${!n.archived && !n.read ? 'disabled' : ''}>${n.archived ? '복원' : '보관'}</button><button type="button" class="btn" data-notice-delete="${esc(id)}">삭제</button>
            </div>
          </div>`;
    }).join('') : '<div class="empty">조건에 맞는 게시물이 없습니다.</div>';
    renderExtraWidgets();
    $$('[data-notice-open]').forEach(button => button.onclick = () => {
        const n = notices.find(item => String(item.id) === button.dataset.noticeOpen);
        if (!n)
            return;
        n.read = true;
        renderNotices();
        saveCM();
        const details = [n.type, noticeCourseName(n), n.category, n.date].filter(Boolean).join(' · ');
        openModal(n.title, `<p style="white-space:pre-wrap;line-height:1.9;color:var(--muted)">${esc(n.body)}</p><p class="note">${esc(details)}</p>`, null);
    });
    $$('[data-notice-toggle]').forEach(button => button.onclick = () => {
        const n = notices.find(item => String(item.id) === button.dataset.noticeToggle);
        if (!n)
            return;
        n.read = !n.read;
        if (!n.read)
            n.archived = false;
        renderNotices();
        saveCM();
    });
    $$('[data-notice-archive]').forEach(b => b.onclick = () => {
        const n = notices.find(n => String(n.id) === b.dataset.noticeArchive);
        if (n && (n.archived || n.read)) {
            const before = !!n.archived;
            n.archived = !before;
            renderAll();
            showFeedback(n.archived ? '공지를 보관했습니다.' : '공지를 복원했습니다.', () => {
                n.archived = before && n.read;
                renderAll();
            });
        }
    });
    $$('[data-notice-delete]').forEach(button => button.onclick = () => {
        const n = notices.find(item => String(item.id) === button.dataset.noticeDelete);
        if (!n || !confirm(`'${n.title}' 게시물을 삭제하시겠습니까?`))
            return;
        notices = notices.filter(item => String(item.id) !== button.dataset.noticeDelete);
        renderAll();
    });
}
// 이전 버전에서 게시물의 과목을 본문에만 저장한 데이터도 인식합니다.
function noticeCourseName(notice) {
    return notice.course || (notice.type === '수업' ? (notice.body.match(/^과목:\s*(.+)$/m)?.[1]?.trim() || '') : '');
}
// ── 수강 과목 관리: 추가·수정·삭제 및 연결 정보 유지 ──
function renderSubjects() {
    $('#subject-count').textContent = `${courses.length}개 과목`;
    $('#subject-list').innerHTML = courses.length ? courses.map((course, index) => {
        const taskCount = tasks.filter(t => t.course === course.name).length;
        const postCount = notices.filter(n => noticeCourseName(n) === course.name).length;
        const classCount = timetableClasses.filter(c => c.name === course.name).length;
        return `<div class="subject-row">
          <span class="subject-swatch" style="background:${/^#[0-9a-fA-F]{6}$/.test(course.color || '') ? course.color : '#5b8def'}"></span>
          <div class="subject-content">
           <strong>${esc(course.name)}</strong>
           <small>과제·시험 ${taskCount}건 · 게시물 ${postCount}건 · 시간표 ${classCount}개</small>
          </div>
          <div class="subject-buttons">
           <button class="btn" type="button" data-subject-edit="${index}">수정</button>
           <button class="btn" type="button" data-subject-delete="${index}">삭제</button>
          </div>
        </div>`;
    }).join('') : '<div class="empty">등록된 수강 과목이 없습니다. 과목 추가 또는 e-Class 붙여넣기를 이용하세요.</div>';
    $$('[data-subject-edit]').forEach(b => b.onclick = () => subjectModal(Number(b.dataset.subjectEdit)));
    $$('[data-subject-delete]').forEach(b => b.onclick = () => removeSubject(Number(b.dataset.subjectDelete)));
}
function subjectModal(index = null) {
    const old = index === null ? null : courses[index];
    if (index !== null && !old)
        return;
    openModal(old ? '수강 과목 수정' : '수강 과목 추가', `<label class="stacklabel">과목명
          <input class="field" name="name" required maxlength="120" value="${esc(old?.name || '')}" placeholder="예: 기초웹프로그래밍">
        </label>
        <label class="stacklabel">표시 색상
          <input class="field" name="color" type="color" value="${esc(old?.color || nextSubjectColor())}">
        </label>`, form => {
        const name = cleanSubjectName(form.get('name'));
        const color = String(form.get('color') || nextSubjectColor());
        if (!name) {
            alert('과목명을 입력하세요.');
            return false;
        }
        if (courses.some(c => c !== old && c.name === name)) {
            alert('이미 등록된 과목입니다.');
            return false;
        }
        if (old) {
            const previous = old.name;
            old.name = name;
            old.color = color;
            if (previous !== name) {
                tasks.forEach(task => {
                    if (task.course === previous)
                        task.course = name;
                });
                notices.forEach(notice => {
                    if (noticeCourseName(notice) === previous) {
                        notice.course = name;
                        // 이전 가져오기 데이터의 과목 표기도 최신 이름으로 갱신합니다.
                        notice.body = notice.body.replace(/^과목:\s*.+$/m, `과목: ${name}`);
                    }
                });
                timetableClasses.forEach(item => {
                    if (item.name === previous)
                        item.name = name;
                });
            }
        }
        else {
            courses.push({ name, color });
        }
        syncSubjectClassColors(name);
        renderAll();
    });
}
function removeSubject(index) {
    const course = courses[index];
    if (!course)
        return;
    const linked = tasks.some(t => t.course === course.name) ||
        notices.some(n => noticeCourseName(n) === course.name) ||
        timetableClasses.some(t => t.name === course.name);
    if (linked) {
        alert('이 과목에 연결된 과제·게시물 또는 시간표가 있습니다. 연결된 데이터를 먼저 정리한 뒤 삭제하세요.');
        return;
    }
    if (!confirm(`수강 과목 "${course.name}"을 삭제하시겠습니까?`))
        return;
    courses.splice(index, 1);
    renderAll();
}
// 과제 관리
// ── 과제 관리: 검색·상태 변경·삭제 ──
function renderCourses() {
    const filter = $('#task-course');
    const previous = filter.value;
    filter.innerHTML = '<option value="all">전체 과목</option>' + courses.map(c => `<option value="${esc(c.name)}">${esc(c.name)}</option>`).join('');
    if ([...filter.options].some(option => option.value === previous))
        filter.value = previous;
    $('#task-total').textContent = tasks.length;
    $('#task-pending').textContent = tasks.filter(t => !t.done).length;
    $('#task-completed').textContent = tasks.filter(t => t.done).length;
    const query = $('#task-search').value.trim().toLowerCase();
    const statusFilter = $('#task-status').value;
    const shown = tasks.filter(t => (!$('#task-urgent-only').checked || (!t.done && t.due <= shift(3))) && archiveMatches(t, $('#task-archive').value) && (filter.value === 'all' || t.course === filter.value) &&
        (statusFilter === 'all' || (statusFilter === 'done' ? t.done : !t.done)) &&
        (t.name + ' ' + t.course).toLowerCase().includes(query)).sort((a, b) => a.due.localeCompare(b.due));
    $('#task-manager-body').innerHTML = shown.length ? shown.map(t => {
        const [label, cls] = status(t);
        return `<tr>
      <td><span class="pill ${cls}">${label}</span></td>
      <td>${esc(t.due)}</td>
      <td>${esc(t.name)}</td>
      <td>${esc(t.type)}</td>
      <td><i class="dot"></i>${esc(t.course)}</td>
      <td><div class="task-fixed-actions"><button class="btn" data-edit="${t.id}">수정</button>
          <button class="btn" data-toggle="${t.id}">${t.done ? '완료 취소' : '완료'}</button>
          <button class="btn" data-task-archive="${t.id}" ${!t.archived && !t.done ? 'disabled' : ''}>${t.archived ? '복원' : '보관'}</button> <button class="iconbtn" title="삭제" data-remove="${t.id}">×</button></div></td>
    </tr>`;
    }).join('') : '<tr><td colspan="6" class="empty">조건에 맞는 과제가 없습니다.</td></tr>';
    bindTaskActions();
    $$('[data-task-archive]').forEach(b => b.onclick = () => {
        const t = tasks.find(t => t.id === Number(b.dataset.taskArchive));
        if (t && (t.archived || t.done)) {
            const before = !!t.archived;
            t.archived = !before;
            renderAll();
            showFeedback(t.archived ? '과제를 보관했습니다.' : '과제를 복원했습니다.', () => {
                t.archived = before && t.done;
                renderAll();
            });
        }
    });
}
function editTask(id) {
    const task = tasks.find(t => t.id === id);
    if (!task)
        return;
    openModal('과제 / 시험 수정', `<div class="formrow">
    <label>과제명<input class="field" name="name" required value="${esc(task.name)}"></label>
    <label>마감일<input class="field" type="date" name="due" value="${esc(task.due)}" required></label>
    <label>과목<select class="field" name="course">${courses.map(c => `<option value="${esc(c.name)}" ${task.course === c.name ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
    <label>종류<select class="field" name="type"><option ${task.type === '과제' ? 'selected' : ''}>과제</option><option ${task.type === '시험' ? 'selected' : ''}>시험</option></select></label>
  </div>`, form => {
        const name = String(form.get('name')).trim();
        if (!name) {
            alert('과제명을 입력해주세요.');
            return false;
        }
        task.name = name;
        task.due = String(form.get('due'));
        task.course = String(form.get('course'));
        task.type = String(form.get('type'));
        renderAll();
    });
}
function deleteTask(id) {
    const task = tasks.find(t => t.id === id);
    if (!task || !confirm('“' + task.name + '” 항목을 삭제할까요? 완료한 항목은 보관할 수도 있습니다.'))
        return;
    tasks = tasks.filter(t => t.id !== id);
    renderAll();
    showFeedback('삭제했습니다.');
}
let feedbackTimer;
function showFeedback(message, undo) {
    const box = $('#action-feedback');
    box.replaceChildren();
    const text = document.createElement('span');
    text.textContent = message;
    box.append(text);
    if (undo) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'btn';
        button.textContent = '실행 취소';
        button.onclick = () => {
            undo();
            showFeedback('이전 상태로 되돌렸습니다.');
        };
        box.append(button);
    }
    box.hidden = false;
    clearTimeout(feedbackTimer);
    feedbackTimer = setTimeout(() => {
        box.hidden = true;
    }, 6500);
}
function bindTaskActions() {
    $$('[data-edit]').forEach(b => b.onclick = () => editTask(Number(b.dataset.edit)));
    $$('[data-toggle]').forEach(b => b.onclick = () => {
        const task = tasks.find(t => t.id === Number(b.dataset.toggle));
        if (task) {
            task.done = !task.done;
            if (!task.done)
                task.archived = false;
            renderAll();
        }
    });
    $$('[data-remove]').forEach(b => b.onclick = () => {
        deleteTask(Number(b.dataset.remove));
    });
}
// 학사 달력
// ── 학사 달력: 월별 일정 출력 ──
function renderCalendar() {
    const y = calDate.getFullYear(), m = calDate.getMonth();
    $('#calendar-month').textContent = `${y}년 ${m + 1}월`;
    const weekdays = ['일', '월', '화', '수', '목', '금', '토'];
    const filterMode = calendarViewFilter;
    const visibleEventEntries = iso => events.filter(e => eventOnDate(e, iso) && (filterMode === 'all' || (filterMode === 'academic' ? e.kind === 'academic' : e.kind !== 'academic')));
    const visibleTaskEntries = iso => filterMode === 'academic' ? [] : tasks.filter(t => !t.archived && t.due === iso);
    let html = weekdays.map((name, index) => `<div class="weekday ${index === 0 ? 'calendar-sunday' : ''}">${name}</div>`).join('');
    const first = new Date(y, m, 1).getDay();
    const last = new Date(y, m + 1, 0).getDate();
    for (let i = 0; i < first; i++)
        html += '<div class="day blank"></div>';
    for (let day = 1; day <= last; day++) {
        const iso = `${y}-${String(m + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        const entries = [];
        for (const e of visibleEventEntries(iso))
            entries.push({ title: e.title, kind: e.kind === 'academic' ? 'academic' : 'personal' });
        for (const t of visibleTaskEntries(iso))
            entries.push({ title: t.name, kind: t.type === '시험' ? 'exam' : 'task' });
        const holiday = publicHoliday(iso);
        const sunday = new Date(y, m, day).getDay() === 0;
        let labels = holiday ? `<em class="holiday-label" title="${esc(holiday)}">${esc(holiday)}</em>` : '';
        for (let i = 0; i < Math.min(entries.length, 2); i++)
            labels += `<em class="cal-${entries[i].kind}" title="${esc(entries[i].title)}">${esc(entries[i].title)}</em>`;
        if (entries.length > 2)
            labels += `<small class="cal-more">외 ${entries.length - 2}건</small>`;
        html += `<button type="button" class="day ${selected === iso ? 'selected' : ''} ${sunday || holiday ? 'calendar-sunday' : ''}" data-date="${iso}">${day}${labels}</button>`;
    }
    $('#calendar-grid').innerHTML = html;
    $$('[data-date]').forEach(button => button.onclick = () => {
        selected = button.dataset.date;
        renderCalendar();
    });
    const filterLabels = { all: '전체 일정', academic: '학사일정', personal: '개인 일정·과제' };
    $('#selected-date-title').textContent = `${selected} ${filterLabels[filterMode]}${publicHoliday(selected) ? ' · ' + publicHoliday(selected) : ''}`;
    const personal = filterMode !== 'academic'
        ? events.filter(e => e.kind !== 'academic' && eventOnDate(e, selected)).map(e => `<div class="item calendar-event-row cal-personal"><div><b>${esc(e.title)}</b><p>개인 일정</p></div><div class="calendar-event-actions"><button type="button" class="btn" data-event-edit="${esc(String(e.id))}">수정</button><button type="button" class="btn" data-event-delete="${esc(String(e.id))}">삭제</button></div></div>`)
        : [];
    const assignments = filterMode !== 'academic'
        ? tasks.filter(t => !t.archived && t.due === selected).map(t => `<div class="item cal-${t.type === '시험' ? 'exam' : 'task'}"><div><b>${esc(t.name)}</b><p>${esc(t.course)} · ${esc(t.type)}${t.done ? ' · 완료' : ' · 미완료'}</p></div></div>`)
        : [];
    const academic = filterMode !== 'personal'
        ? events.filter(e => e.kind === 'academic' && eventOnDate(e, selected)).map(e => `<div class="item academic-event cal-academic"><div><b>${esc(e.title)}</b><p>학사일정 · ${esc(eventRange(e))}</p></div><button class="btn" data-event-delete="${esc(e.id)}">삭제</button></div>`)
        : [];
    $('#date-events').innerHTML = personal.length || assignments.length || academic.length ? [...academic, ...personal, ...assignments].join('') : '<div class="empty">이 날짜에는 일정이 없습니다.</div>';
    renderExtraWidgets();
    $$('[data-calendar-filter]').forEach(button => {
        button.onclick = () => {
            calendarViewFilter = button.dataset.calendarFilter;
            renderCalendar();
        };
        button.classList.toggle('active', button.dataset.calendarFilter === calendarViewFilter);
        button.setAttribute('aria-pressed', String(button.dataset.calendarFilter === calendarViewFilter));
    });
    $$('[data-event-edit]').forEach(button => button.onclick = () => editPersonalEvent(button.dataset.eventEdit));
    $$('[data-event-delete]').forEach(button => button.onclick = () => {
        const eventItem = events.find(e => String(e.id) === button.dataset.eventDelete);
        if (!eventItem || !confirm(`'${eventItem.title}' 일정을 삭제하시겠습니까?`))
            return;
        events = events.filter(e => String(e.id) !== button.dataset.eventDelete);
        renderAll();
    });
}
function editPersonalEvent(id) {
    const entry = events.find(e => String(e.id) === String(id));
    if (!entry)
        return;
    openModal('개인 일정 수정', `<label class="stacklabel">일정명<input class="field" name="title" value="${esc(entry.title)}" required></label><label class="stacklabel">날짜<input class="field" type="date" name="date" value="${esc(entry.date)}" required></label>`, fields => {
        const title = String(fields.get('title') || '').trim();
        const date = String(fields.get('date') || '');
        if (!title || !/^\d{4}-\d{2}-\d{2}$/.test(date))
            return false;
        entry.title = title;
        entry.date = date;
        selected = date;
        calDate = new Date(date + 'T00:00:00');
        renderAll();
    });
}
// 학기별 학점 계산
// ── 학점 계산기: 과목 입력·학기별 평점 ──
function renderGrades() {
    const picker = $('#semester-picker');
    const terms = Object.keys(semesterGrades).sort().reverse();
    picker.innerHTML = terms.map(t => `<option value="${t}">${semesterLabel(t)}</option>`).join('');
    picker.value = activeSemester;
    const rows = semesterGrades[activeSemester] || [];
    $('#grade-rows').innerHTML = rows.map(r => `
        <div class="grade-row">
            <input class="field" aria-label="과목명" data-gname="${r.id}" value="${esc(r.name)}" placeholder="과목명">
            <input class="field" aria-label="이수학점" type="number" min="0" max="30" step="1" data-gcredit="${r.id}" value="${r.credit}">
            <select class="field" aria-label="성적" data-ggrade="${r.id}">${GRADE_OPTIONS.map(o => `<option value="${o}" ${r.grade === o ? 'selected' : ''}>${o || '미입력'}</option>`).join('')}</select>
            <button class="btn" title="과목 삭제" aria-label="과목 삭제" data-gremove="${r.id}">×</button>
        </div>`).join('') || '<p class="note">등록된 과목이 없습니다. 과목 추가 버튼을 눌러주세요.</p>';
    $$('[data-gname]').forEach(e => e.oninput = () => {
        const item = rows.find(r => r.id === e.dataset.gname);
        if (item) {
            item.name = e.value;
            saveSemesterGrades();
        }
    });
    $$('[data-gcredit]').forEach(e => e.oninput = () => {
        const item = rows.find(r => r.id === e.dataset.gcredit);
        if (item) {
            item.credit = Math.max(0, Number(e.value) || 0);
            saveSemesterGrades();
            updateGpa();
        }
    });
    $$('[data-ggrade]').forEach(e => e.onchange = () => {
        const item = rows.find(r => r.id === e.dataset.ggrade);
        if (item) {
            item.grade = e.value;
            saveSemesterGrades();
            updateGpa();
        }
    });
    $$('[data-gremove]').forEach(e => e.onclick = () => {
        semesterGrades[activeSemester] = rows.filter(r => r.id !== e.dataset.gremove);
        saveSemesterGrades();
        renderGrades();
    });
    updateGpa();
}
function updateGpa() {
    const current = semesterResult(semesterGrades[activeSemester] || []);
    $('#gpa').textContent = current.credits ? current.gpa : '—';
    const terms = Object.keys(semesterGrades).sort().reverse();
    const results = terms.map(term => ({ term, ...semesterResult(semesterGrades[term]) }));
    const credits = results.reduce((s, r) => s + r.credits, 0);
    const points = results.reduce((s, r) => s + r.points, 0);
    $('#cumulative-gpa').textContent = credits ? (points / credits).toFixed(2) : '—';
    $('#cumulative-credits').textContent = `전체 ${credits}학점 반영 · P/NP 제외`;
    renderExtraWidgets();
    renderGpaChart(results);
    $('#semester-summary').innerHTML = results.map(r => `<tr><td>${semesterLabel(r.term)}</td><td>${r.credits}학점</td><td><b>${r.gpa}</b></td></tr>`).join('');
}
$('#semester-picker').onchange = e => {
    activeSemester = e.target.value;
    renderGrades();
};
$('#add-semester').onclick = () => {
    const yearText = prompt('추가할 학년도 (예: 2025)', String(new Date().getFullYear()));
    if (yearText === null)
        return;
    const year = yearText.trim();
    if (!/^\d{4}$/.test(year) || Number(year) < 1900 || Number(year) > 2100) {
        alert('학년도는 1900~2100 사이의 네 자리 숫자로 입력해주세요.');
        return;
    }
    const term = prompt('학기 번호를 입력하세요 (1 또는 2)', '1');
    if (term === null)
        return;
    if (!['1', '2'].includes(term.trim())) {
        alert('학기는 1 또는 2로 입력해주세요.');
        return;
    }
    const key = `${year}-${term.trim()}`;
    if (Object.hasOwn(semesterGrades, key)) {
        alert('이미 등록된 학기입니다.');
        activeSemester = key;
        renderGrades();
        return;
    }
    semesterGrades[key] = [];
    activeSemester = key;
    saveSemesterGrades();
    renderGrades();
};
$('#remove-semester').onclick = () => {
    if (Object.keys(semesterGrades).length <= 1) {
        alert('최소 한 개의 학기는 남아 있어야 합니다.');
        return;
    }
    if (!confirm(`${semesterLabel(activeSemester)}의 모든 과목을 삭제할까요?`))
        return;
    delete semesterGrades[activeSemester];
    activeSemester = Object.keys(semesterGrades).sort().reverse()[0];
    saveSemesterGrades();
    renderGrades();
};
// ── 공통 팝업: 등록·수정 다이얼로그 ──
function openModal(title, fields, handler) {
    $('#modal-title').textContent = title;
    $('#modal-fields').innerHTML = fields;
    formHandler = handler;
    const submit = $('#modal-form').querySelector('button[type=submit]');
    if (submit)
        submit.hidden = !handler;
    $('#modal-cancel').textContent = handler ? '취소' : '닫기';
    $('#modal').showModal();
}
$('#modal-cancel').onclick = () => $('#modal').close();
$('#modal-form').onsubmit = e => {
    e.preventDefault();
    if (formHandler) {
        const accepted = formHandler(new FormData(e.target));
        if (accepted !== false)
            $('#modal').close();
    }
    else
        $('#modal').close();
};
// ── 등록 팝업: 과제·수업·개인 일정 ──
function assignmentModal() {
    if (!courses.length) {
        alert('먼저 과제 관리에서 수강 과목을 등록해주세요.');
        return;
    }
    openModal('새 과제 / 시험 등록', `<div class="formrow"><label>과제명<input class="field" name="name" required placeholder="예: 발표 자료 제출"></label><label>마감일<input class="field" type="date" name="due" value="${shift(3)}" required></label><label>과목<select class="field" name="course">${courses.map(c => `<option>${esc(c.name)}</option>`).join('')}</select></label><label>종류<select class="field" name="type"><option>과제</option><option>시험</option></select></label></div>`, f => {
        const name = String(f.get('name')).trim();
        if (!name) {
            alert('과제명을 입력해주세요.');
            return false;
        }
        tasks.push({ id: uid(), name: name, due: f.get('due'), course: f.get('course'), type: f.get('type'), done: false });
        renderAll();
    });
}
function courseModal() {
    page('courses');
    subjectModal();
}
function eventModal() {
    openModal('일정 추가', `<label class="stacklabel">일정명<input class="field" name="title" required placeholder="예: 학과 행사"></label><label class="stacklabel">날짜<input class="field" type="date" name="date" value="${selected}" required></label>`, f => {
        const title = String(f.get('title')).trim();
        if (!title) {
            alert('일정명을 입력해주세요.');
            return false;
        }
        events.push({ id: String(uid()), date: f.get('date'), title: title, kind: 'personal' });
        selected = f.get('date');
        calDate = new Date(selected + 'T00:00:00');
        calendarViewFilter = 'all';
        renderAll();
    });
}
// ── 사용자 이벤트: 버튼·검색·필터 연결 ──
$('#new-assignment').onclick = assignmentModal;
$('#new-notice').onclick = () => page('notices');
$('#go-calendar').onclick = () => page('calendar');
$('#go-grades').onclick = () => page('grades');
$('#event-add').onclick = eventModal;
$('#add-course-btn').onclick = () => page('courses');
$('#course-add2').onclick = assignmentModal;
$('#add-grade').onclick = () => {
    semesterGrades[activeSemester].push({ id: String(uid()), name: '', credit: 3, grade: '' });
    saveSemesterGrades();
    renderGrades();
};
function changeCalendarMonth(delta) {
    calDate = new Date(calDate.getFullYear(), calDate.getMonth() + delta, 1);
    selected = dateISO(calDate);
    renderCalendar();
}
$('#prev-month').onclick = () => changeCalendarMonth(-1);
$('#next-month').onclick = () => changeCalendarMonth(1);
$('#calendar-today').onclick = () => {
    calDate = new Date();
    selected = dateISO(calDate);
    renderCalendar();
};
$$('[data-mode]').forEach(b => b.onclick = () => {
    mode = b.dataset.mode;
    $$('[data-mode]').forEach(x => x.classList.toggle('sel', x === b));
    renderOverview();
});
$('#assignment-search').oninput = renderOverview;
$('#show-completed').onchange = renderOverview;
$('#exams-only').onchange = renderOverview;
$('#assignment-filter').onchange = renderOverview;
$('#task-search').oninput = renderCourses;
$('#task-course').onchange = renderCourses;
$('#task-status').onchange = renderCourses;
$('#task-urgent-only').onchange = renderCourses;
$('#notice-search').oninput = renderNotices;
$('#notice-filter').onchange = renderNotices;
$('#notice-course').onchange = renderNotices;
$('#notice-read-filter').onchange = renderNotices;
$('#subject-add').onclick = () => subjectModal();
// ── 통합 화면 새로고침 및 상태 저장 ──
function renderAll() {
    let filter = $('#assignment-filter'), old = filter.value;
    filter.innerHTML = '<option value="all">전체 과목</option>' + courses.map(c => `<option value="${esc(c.name)}">${esc(c.name)}</option>`).join('');
    if ([...filter.options].some(o => o.value === old))
        filter.value = old;
    renderOverview();
    renderNotices();
    renderCourses();
    renderSubjects();
    renderCalendar();
    renderGrades();
    renderTimetables();
    renderNotifications();
    saveCM();
}
// ── 마무리 이벤트: 시간표·알림·사이드바 ──
$('#sidebar-toggle').onclick = () => {
    sidebarCollapsed = !sidebarCollapsed;
    sidebarState();
    saveCM();
};
$('#dashboard-add-class').onclick = () => classModal();
$('#timetable-add-class').onclick = () => classModal();
$('#timetable-add-second').onclick = () => classModal();
function markAllNotificationsRead() {
    notificationItems().forEach(t => readNotifications[t.key] = true);
    saveCM();
    renderNotifications();
}
function setNotifyPopover(open) {
    $('#notify-popover').classList.toggle('open', open);
    $('#notify-popover').setAttribute('aria-hidden', open ? 'false' : 'true');
    $('#notify-top').setAttribute('aria-expanded', open ? 'true' : 'false');
}
$('#notify-top').onclick = (e) => {
    e.stopPropagation();
    setNotifyPopover(!$('#notify-popover').classList.contains('open'));
};
$('#popover-mark-read').onclick = markAllNotificationsRead;
document.addEventListener('click', e => {
    if (!$('#notify-popover').contains(e.target) && !$('#notify-top').contains(e.target))
        setNotifyPopover(false);
});
document.addEventListener('keydown', e => {
    if (e.key === 'Escape')
        setNotifyPopover(false);
});
// ── e-Class 붙여넣기: 위젯별 텍스트 구간 분리 ──
// 실제 사이트에 요청을 보내지 않고 사용자가 입력한 문자열만 다룹니다.
const pasteSectionTitles = {
    schedule: ['일 정', '일정'],
    courses: ['수강 과목 정보'],
    posts: ['새로운 게시물'],
    other: ['받은 쪽지', '보낸 쪽지', '내 글 목록', '내글 목록댓글 목록', '내 댓글 목록', '관심강좌']
};
let pendingPasteItems = null;
function normalizePasteLine(line) {
    return line.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
}
function identifyPasteSection(line) {
    const title = normalizePasteLine(line);
    for (const [section, names] of Object.entries(pasteSectionTitles)) {
        if (names.includes(title))
            return section;
    }
    return null;
}
function splitPasteSections(rawText) {
    const sections = { schedule: [], courses: [], posts: [] };
    let current = null;
    const lines = rawText.replace(/\r\n?/g, '\n').split('\n');
    for (const rawLine of lines) {
        const line = normalizePasteLine(rawLine);
        if (!line)
            continue;
        const heading = identifyPasteSection(line);
        if (heading !== null) {
            current = heading;
            continue;
        }
        if (current && Object.hasOwn(sections, current)) {
            sections[current].push(line);
        }
    }
    return sections;
}
// ── e-Class 붙여넣기: 일정의 과제·시험과 수강 과목 파싱 ──
function parsePasteSchedule(lines) {
    const found = [];
    const seen = new Set();
    let course = '';
    let pending = null;
    const periodPattern = /\(\s*(\d{4})[.-](\d{2})[.-](\d{2})\s+\d{2}:\d{2}\s*~\s*(\d{4})[.-](\d{2})[.-](\d{2})\s+\d{2}:\d{2}\s*\)/;
    for (const line of lines) {
        // 일정 위젯의 날짜(예: 2026.10.29)는 마감일이 아니라 표시 날짜입니다.
        if (/^\d{4}[.-]\d{2}[.-]\d{2}$/.test(line)) {
            course = '';
            pending = null;
            continue;
        }
        const taskMatch = line.match(/^\[(과제|시험)\]\s*(.+)$/);
        if (taskMatch) {
            pending = { type: taskMatch[1], name: taskMatch[2].trim(), course: cleanSubjectName(course) };
            continue;
        }
        const period = line.match(periodPattern);
        if (period && pending && pending.course && pending.name) {
            const due = `${period[4]}-${period[5]}-${period[6]}`;
            const key = `${pending.course}|${pending.type}|${pending.name}|${due}`;
            if (!seen.has(key)) {
                found.push({ ...pending, due });
                seen.add(key);
            }
            pending = null;
            continue;
        }
        if (!pending && line && !line.startsWith('[') && !/^\(/.test(line)) {
            course = cleanSubjectName(line);
        }
    }
    return found;
}
function parsePasteCourses(lines) {
    const found = new Set();
    for (const line of lines) {
        const matched = line.match(/^과목명\s+(.+)$/);
        if (matched && cleanSubjectName(matched[1]))
            found.add(cleanSubjectName(matched[1]));
    }
    return [...found];
}
// ── e-Class 붙여넣기: 새로운 게시물 파싱 ──
function parsePastePosts(lines) {
    const found = [];
    const seen = new Set();
    for (let i = 0; i < lines.length - 1; i++) {
        const match = lines[i].match(/^\[(공지사항|강의자료실|과제|기타)\]\s*(.+)$/);
        if (!match)
            continue;
        const details = lines[i + 1].match(/^(.+?)\s+(\d{4})-(\d{2})-(\d{2})$/);
        if (!details)
            continue;
        const item = {
            category: match[1],
            title: match[2].trim(),
            course: cleanSubjectName(details[1]),
            date: `${details[2]}-${details[3]}-${details[4]}`
        };
        const key = `${item.course}|${item.category}|${item.title}|${item.date}`;
        if (item.title && item.course && !seen.has(key)) {
            found.push(item);
            seen.add(key);
        }
        i++;
    }
    return found;
}
// ── e-Class 붙여넣기: 분석 결과 확인 및 선택 등록 ──
function describePasteItem(category, item) {
    if (category === 'schedule')
        return {
            title: item.name,
            details: `${item.course} · ${item.type} · 마감 ${item.due}`
        };
    if (category === 'courses')
        return { title: item, details: '수강 과목' };
    return {
        title: `[${item.category}] ${item.title}`,
        details: `${item.course} · 게시 ${item.date}`
    };
}
function openPreviewDialog(selector) {
    const dialog = $(selector);
    if (!dialog.open)
        dialog.showModal();
}
function closePreviewDialog(selector) {
    const dialog = $(selector);
    if (dialog.open)
        dialog.close();
}
$('#paste-preview-close').addEventListener('click', () => closePreviewDialog('#paste-preview'));
$('#timetable-preview-close').addEventListener('click', () => closePreviewDialog('#timetable-paste-preview'));
function showPastePreview(items) {
    pendingPasteItems = items;
    const groups = [
        ['schedule', '일정에서 찾은 과제·시험'],
        ['courses', '수강 과목'],
        ['posts', '새로운 게시물']
    ];
    $('#paste-summary').textContent = `과제·시험 ${items.schedule.length}건, 과목 ${items.courses.length}개, 게시물 ${items.posts.length}건을 찾았습니다. 등록할 항목을 확인하세요.`;
    $('#paste-preview-content').innerHTML = groups.map(([category, label]) => {
        if (!items[category].length)
            return '';
        return `<div class="paste-preview-group"><h4>${esc(label)}</h4><div class="paste-preview-list">${items[category].map((item, index) => {
            const content = describePasteItem(category, item);
            return `<label class="paste-preview-row"><input type="checkbox" data-import-category="${category}" data-import-index="${index}" checked><span><b>${esc(content.title)}</b><small>${esc(content.details)}</small></span></label>`;
        }).join('')}</div></div>`;
    }).join('');
    openPreviewDialog('#paste-preview');
}
$('#paste-form').addEventListener('submit', event => {
    event.preventDefault();
    const rawText = $('#paste-text').value.trim();
    const selected = new Set($$('input[name="paste-widget"]:checked').map(el => el.value));
    if (!rawText || selected.size === 0) {
        $('#paste-feedback').textContent = '복사한 내용을 입력하고 분석할 위젯을 하나 이상 선택하세요.';
        return;
    }
    const sections = splitPasteSections(rawText);
    const items = {
        schedule: selected.has('schedule') ? parsePasteSchedule(sections.schedule) : [],
        courses: selected.has('courses') ? parsePasteCourses(sections.courses) : [],
        posts: selected.has('posts') ? parsePastePosts(sections.posts) : []
    };
    showPastePreview(items);
    $('#paste-feedback').textContent = '분석 결과를 확인한 후 등록 버튼을 누르세요. 복사한 원문은 저장하지 않습니다.';
});
$('#paste-import').addEventListener('click', () => {
    if (!pendingPasteItems)
        return;
    const counts = { schedule: 0, courses: 0, posts: 0 };
    // 기존 항목은 중복 등록하지 않습니다.
    for (const input of $$('#paste-preview-content input:checked')) {
        const category = input.dataset.importCategory;
        const index = Number(input.dataset.importIndex);
        const item = pendingPasteItems[category]?.[index];
        if (!item)
            continue;
        if (category === 'courses') {
            if (!courses.some(c => c.name === item)) {
                ensureSubject(item);
                counts.courses++;
            }
        }
        else if (category === 'schedule') {
            if (!tasks.some(t => t.course === item.course && t.name === item.name && t.type === item.type && t.due === item.due)) {
                tasks.push({ id: uid(), ...item, done: false });
                counts.schedule++;
            }
            if (!courses.some(c => c.name === item.course)) {
                ensureSubject(item.course);
                counts.courses++;
            }
        }
        else if (category === 'posts') {
            // 게시물 역시 수강 과목과 연결하며, 과목 목록에 없으면 자동 등록합니다.
            if (!courses.some(c => c.name === item.course)) {
                ensureSubject(item.course);
                counts.courses++;
            }
            const title = `[${item.category}] ${item.title}`;
            if (!notices.some(n => n.title === title && n.date === item.date && noticeCourseName(n) === item.course)) {
                notices.push({
                    id: String(uid()), read: false, type: '수업', course: item.course, category: item.category,
                    title, date: item.date,
                    body: `과목: ${item.course}\n게시판: ${item.category}\n제목: ${item.title}`
                });
                counts.posts++;
            }
        }
    }
    renderAll();
    $('#paste-feedback').textContent = `등록 완료: 과제·시험 ${counts.schedule}건, 수강 과목 ${counts.courses}개, 게시물 ${counts.posts}건. 이미 등록된 정보는 중복 추가하지 않았습니다.`;
    closePreviewDialog('#paste-preview');
    pendingPasteItems = null;
    // 원본 텍스트가 계속 남지 않도록 등록 후 입력창을 비웁니다.
    $('#paste-text').value = '';
});
// ── e-Class 학습 시간표: HTML 표 붙여넣기 (학교 서버에는 접속하지 않음) ──
let pastedTimetableTable = null;
let pendingTimetableClasses = [];
function setPasteMode(mode) {
    closePreviewDialog('#paste-preview');
    closePreviewDialog('#timetable-paste-preview');
    $('#paste-home-panel').hidden = mode !== 'home';
    $('#paste-timetable-panel').hidden = mode !== 'timetable';
    $('#paste .heading p').textContent = mode === 'timetable'
        ? 'e-Class 학습 시간표를 복사해 요일·시간·과목을 등록합니다.'
        : '내 강의실 홈에서 직접 복사한 텍스트를 분석해 과제·과목·게시물을 등록합니다.';
}
$$('input[name="paste-mode"]').forEach(input => input.addEventListener('change', () => {
    if (input.checked)
        setPasteMode(input.value);
}));
// 붙여넣은 HTML은 신뢰하지 않습니다. 표의 글자와 셀 배치만 새 DOM으로 복사합니다.
function timetableCellText(cell) {
    const clone = cell.cloneNode(true);
    clone.querySelectorAll('br').forEach(el => el.replaceWith('\n'));
    clone.querySelectorAll('p,div,li').forEach(el => el.append('\n'));
    return (clone.textContent || '').replace(/\u00a0/g, ' ').split(/\r?\n/).map(t => t.trim()).filter(Boolean);
}
function findTimetableTable(html) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    return [...doc.querySelectorAll('table')].find(table => {
        const firstRows = [...table.rows].slice(0, 3);
        return firstRows.some(row => {
            const headers = [...row.cells].map(cell => (cell.textContent || '').trim());
            return headers.some(t => t === '월') && headers.some(t => t === '금') && headers.some(t => t === '시간');
        });
    }) || null;
}
function safeTimetableTable(table) {
    const safe = document.createElement('table');
    for (const srcRow of table.rows) {
        const tr = safe.insertRow();
        for (const srcCell of srcRow.cells) {
            const cell = document.createElement(srcCell.tagName === 'TH' ? 'th' : 'td');
            cell.textContent = timetableCellText(srcCell).join(' / ');
            cell.colSpan = Math.min(srcCell.colSpan || 1, 8);
            cell.rowSpan = Math.min(srcCell.rowSpan || 1, 20);
            tr.append(cell);
        }
    }
    return safe;
}
const richPaste = $('#timetable-rich-paste');
richPaste.addEventListener('paste', event => {
    event.preventDefault();
    pastedTimetableTable = null;
    pendingTimetableClasses = [];
    closePreviewDialog('#timetable-paste-preview');
    const html = event.clipboardData?.getData('text/html') || '';
    const table = html ? findTimetableTable(html) : null;
    richPaste.replaceChildren();
    if (!table) {
        richPaste.textContent = (event.clipboardData?.getData('text/plain') || '').slice(0, 8000);
        $('#timetable-paste-feedback').textContent = 'HTML 시간표 표를 찾지 못했습니다. 시간·요일 제목을 포함해 표 전체를 선택한 뒤 다시 복사하세요. 일반 텍스트만으로는 요일을 구별할 수 없습니다.';
        return;
    }
    pastedTimetableTable = table;
    richPaste.append(safeTimetableTable(table));
    $('#timetable-paste-feedback').textContent = 'HTML 표를 인식했습니다. 시간표 분석하기를 눌러 등록할 수업을 확인하세요.';
});
// 수동 편집한 내용은 클립보드의 원본 표와 달라질 수 있으므로 다시 복사하도록 안내합니다.
richPaste.addEventListener('input', () => {
    if (pastedTimetableTable) {
        pastedTimetableTable = null;
        pendingTimetableClasses = [];
        closePreviewDialog('#timetable-paste-preview');
        $('#timetable-paste-feedback').textContent = '붙여넣은 표를 수정했습니다. 정확한 분석을 위해 원본 시간표를 다시 붙여넣으세요.';
    }
});
$('#timetable-paste-clear').addEventListener('click', () => {
    pastedTimetableTable = null;
    pendingTimetableClasses = [];
    richPaste.replaceChildren();
    closePreviewDialog('#timetable-paste-preview');
    $('#timetable-paste-feedback').textContent = '';
});
function parseTimetableHtmlTable(table) {
    // rowspan / colspan을 실제 격자 위치로 확장해 빈 칸도 요일 순서대로 보존합니다.
    const grid = [];
    for (let r = 0; r < table.rows.length; r++) {
        if (!grid[r])
            grid[r] = [];
        let col = 0;
        for (const cell of table.rows[r].cells) {
            while (grid[r][col] !== undefined)
                col++;
            const colspan = Math.min(cell.colSpan || 1, 8);
            const rowspan = Math.min(cell.rowSpan || 1, 20);
            for (let dr = 0; dr < rowspan; dr++) {
                if (!grid[r + dr])
                    grid[r + dr] = [];
                for (let dc = 0; dc < colspan; dc++)
                    grid[r + dr][col + dc] = cell;
            }
            col += colspan;
        }
    }
    const labels = ['월', '화', '수', '목', '금', '토', '일'];
    const headerIndex = grid.findIndex(row => row && row.some(cell => cell && timetableCellText(cell).some(t => t === '시간')) && row.some(cell => cell && timetableCellText(cell).some(t => t === '월')));
    if (headerIndex < 0)
        throw new Error('시간·요일 머리글을 찾지 못했습니다. 시간표 전체를 복사했는지 확인해주세요.');
    const headers = grid[headerIndex].map(cell => cell ? timetableCellText(cell).join(' ').trim() : '');
    const dayCols = labels.map(day => headers.findIndex(t => t === day));
    if (dayCols.slice(0, 5).some(n => n < 0))
        throw new Error('월요일부터 금요일까지의 열을 찾지 못했습니다.');
    const timeCol = headers.findIndex(t => t === '시간');
    const entries = [];
    const ignoredWeekend = new Set();
    for (let r = headerIndex + 1; r < grid.length; r++) {
        const row = grid[r];
        if (!row || !row[timeCol])
            continue;
        const timing = timetableCellText(row[timeCol]).join(' ');
        const period = timing.match(/(\d{1,2})\s*교시/);
        const range = timing.match(/(\d{1,2}):(\d{2})\s*[~〜～\-–]\s*(\d{1,2}):(\d{2})/);
        if (!period || !range)
            continue;
        const periodNum = Number(period[1]);
        const start = `${range[1].padStart(2, '0')}:${range[2]}`;
        const end = `${range[3].padStart(2, '0')}:${range[4]}`;
        if (minutes(start) >= minutes(end))
            continue;
        for (let d = 0; d < dayCols.length; d++) {
            const col = dayCols[d];
            if (col < 0 || !row[col] || row[col] === row[timeCol])
                continue;
            const parts = timetableCellText(row[col]);
            if (!parts.length)
                continue;
            const name = cleanSubjectName(parts[0]);
            if (!name || name === '시간' || labels.includes(name))
                continue;
            if (d >= 5) {
                ignoredWeekend.add(labels[d]);
                continue;
            }
            const instructor = parts.slice(1).join(' ').trim();
            entries.push({ day: d, period: periodNum, start, end, name, instructor });
        }
    }
    // 같은 요일에 동일한 과목이 연속된 교시에 표시되면 하나의 수업으로 결합합니다.
    entries.sort((a, b) => a.day - b.day || a.period - b.period || a.name.localeCompare(b.name));
    const combined = [];
    for (const entry of entries) {
        const prev = combined[combined.length - 1];
        if (prev && prev.day === entry.day && prev.name === entry.name && prev.instructor === entry.instructor && prev.lastPeriod + 1 === entry.period) {
            prev.end = entry.end;
            prev.lastPeriod = entry.period;
        }
        else {
            combined.push({ ...entry, lastPeriod: entry.period });
        }
    }
    return { classes: combined, weekendSkipped: [...ignoredWeekend] };
}
$('#timetable-paste-analyze').addEventListener('click', () => {
    closePreviewDialog('#timetable-paste-preview');
    if (!pastedTimetableTable) {
        $('#timetable-paste-feedback').textContent = '시간표 HTML 표가 없습니다. e-Class에서 표 전체를 복사해 붙여넣으세요.';
        return;
    }
    try {
        const result = parseTimetableHtmlTable(pastedTimetableTable);
        pendingTimetableClasses = result.classes;
        if (!result.classes.length) {
            $('#timetable-paste-feedback').textContent = '수업을 찾지 못했습니다. 시간표에 수업이 표시되어 있는지 확인해주세요.';
            return;
        }
        $('#timetable-paste-summary').textContent = `${result.classes.length}개 수업 블록을 찾았습니다. 실제 요일과 시간이 맞는지 확인하세요.${result.weekendSkipped.length ? ' 토·일 수업은 현재 Campus Mate의 평일 시간표만 지원하여 제외했습니다.' : ''}`;
        $('#timetable-paste-items').innerHTML = result.classes.map((item, i) => `<label class="paste-preview-row"><input type="checkbox" data-time-class-index="${i}" checked><span><b>${esc(item.name)}</b><small>${esc(daysKo[item.day])}요일 ${esc(item.start)}~${esc(item.end)}${item.instructor ? ' · 담당 ' + esc(item.instructor) : ''}</small></span></label>`).join('');
        openPreviewDialog('#timetable-paste-preview');
        $('#timetable-paste-feedback').textContent = '등록할 수업을 선택하고 확인한 뒤 등록하세요.';
    }
    catch (error) {
        pendingTimetableClasses = [];
        $('#timetable-paste-feedback').textContent = error.message || '표 분석에 실패했습니다.';
    }
});
$('#timetable-paste-import').addEventListener('click', () => {
    if (!pendingTimetableClasses.length)
        return;
    let added = 0, skipped = 0;
    for (const checkbox of $$('#timetable-paste-items input:checked')) {
        const item = pendingTimetableClasses[Number(checkbox.dataset.timeClassIndex)];
        if (!item)
            continue;
        const same = timetableClasses.some(c => c.day === item.day && c.start === item.start && c.end === item.end && cleanSubjectName(c.name) === item.name);
        if (same || overlaps(item)) {
            skipped++;
            continue;
        }
        const existing = courses.find(c => c.name === item.name);
        const color = existing?.color || nextSubjectColor();
        timetableClasses.push({ id: uid(), name: item.name, day: item.day, start: item.start, end: item.end, instructor: item.instructor, room: '', color });
        if (!existing)
            courses.push({ name: item.name, color });
        added++;
    }
    renderAll();
    $('#timetable-paste-feedback').textContent = `시간표 등록 완료: ${added}개 추가, ${skipped}개 중복 또는 시간 겹침으로 제외. 왼쪽 '주간 시간표'에서 확인하거나 수정하세요.`;
    closePreviewDialog('#timetable-paste-preview');
    pendingTimetableClasses = [];
    pastedTimetableTable = null;
    richPaste.replaceChildren();
});
// 대시보드: 과제/시험 목록을 시간표 아래, 바로가기 버튼 위에 배치합니다.
// 기존 요소를 이동하므로 목록의 검색 및 편집 기능은 그대로 유지됩니다.
const overviewAssignmentCard = $('#assignment-body').closest('.card');
$('#overview .actions').before(overviewAssignmentCard);
// 학사일정: 사용자가 제공한 표만 분석합니다. 학교 서버에는 접속하지 않습니다.
function eventOnDate(e, date) {
    return e.date <= date && (e.end || e.date) >= date;
}
function eventRange(e) {
    return e.date + ((e.end && e.end !== e.date) ? ' ~ ' + e.end : '');
}
function validAcademicDate(year, month, day) {
    const d = new Date(year, month - 1, day);
    return d.getFullYear() === year && d.getMonth() === month - 1 && d.getDate() === day ? dateISO(d) : '';
}
// 교재 6·7장: 문자열, 배열, 반복문과 조건문으로 표의 열을 구분
function parseAcademicSchedule(text, startYear) {
    const result = [], rejected = [];
    let year = Number(startYear), lastMonth = 0, pending = null;
    if (!Number.isInteger(year) || year < 1900 || year > 2100)
        return { rows: [], rejected: ['시작 연도를 확인하세요.'] };
    // 날짜와 제목을 기준으로 분석: 표의 빈칸이나 열 개수에 의존하지 않음.
    const datePattern = /^(\d{1,2})\/(\d{1,2})(?:\s*\([일월화수목금토]\))?(?:\s*[~～〜–—-]\s*(\d{1,2})\/(\d{1,2})(?:\s*\([일월화수목금토]\))?)?\s*/;
    // 학교 표에 포함된 비고 부서명은 제목 끝에서만 제거.
    const departments = /(?:^|\s)(?:미래\s*교육\s*과|총\s*무\s*과|교\s*직\s*과|재\s*무\s*과|학생\s*지원\s*과|입\s*학\s*처|교\s*무\s*과)\s*$/;
    function finish() {
        if (!pending)
            return;
        pending.title = pending.title.replace(departments, '').trim();
        if (pending.title)
            result.push(pending);
        else
            rejected.push('제목 없음: ' + pending.date);
        pending = null;
    }
    const lines = String(text).replace(/<br\s*\/?\s*>/gi, '\n').split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
        let line = lines[i].replace(/\*\*/g, '').replace(/\\~/g, '~').replace(/\\$/, '').replace(/[|\t]/g, ' ').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
        if (!line || /^[- :]+$/.test(line) || /이전년도|다음년도/.test(line) || /^월\s+일정\s+내용/.test(line))
            continue;
        const explicit = line.match(/^(\d{4})\s*년(?!도)(?:\s*|$)/);
        if (explicit) {
            finish();
            year = Number(explicit[1]);
            lastMonth = 0;
            line = line.slice(explicit[0].length).trim();
        }
        const monthLabel = line.match(/^\d{1,2}\s*월(?:\s+|$)/);
        if (monthLabel)
            line = line.slice(monthLabel[0].length).trim();
        if (!line)
            continue;
        const match = line.match(datePattern);
        if (!match) {
            // 여러 줄로 복사된 일정 제목/부서명은 직전 일정에 연결.
            if (pending && !/^\d{4}학년도$/.test(line))
                pending.title += ' ' + line;
            else
                rejected.push('행 ' + (i + 1) + ': 날짜 확인 필요');
            continue;
        }
        finish();
        const month = Number(match[1]), day = Number(match[2]);
        const endMonth = match[3] ? Number(match[3]) : month;
        const endDay = match[4] ? Number(match[4]) : day;
        if (lastMonth === 12 && month === 1)
            year++;
        const date = validAcademicDate(year, month, day);
        const end = validAcademicDate(year + (endMonth < month ? 1 : 0), endMonth, endDay);
        if (!date || !end || end < date) {
            rejected.push('행 ' + (i + 1) + ': 올바르지 않은 기간');
            continue;
        }
        lastMonth = month;
        pending = { date: date, end: end, title: line.slice(match[0].length).trim(), department: '', kind: 'academic' };
    }
    finish();
    return { rows: result, rejected: rejected };
}
function academicKey(e) {
    return e.date + '|' + (e.end || e.date) + '|' + e.title.trim();
}
function setupAcademicImport() {
    const input = $('#academic-paste'), preview = $('#academic-preview');
    let pending = [];
    $('#academic-analyze').onclick = function () {
        const parsed = parseAcademicSchedule(input.value, $('#academic-year').value);
        pending = [];
        const keys = {};
        for (const e of events)
            if (e.kind === 'academic')
                keys[academicKey(e)] = true;
        let duplicates = 0;
        for (const e of parsed.rows) {
            const key = academicKey(e);
            if (keys[key])
                duplicates++;
            else {
                keys[key] = true;
                pending.push(e);
            }
        }
        $('#academic-status').textContent = '새 일정 ' + pending.length + '건 · 중복 ' + duplicates + '건 · 확인 필요 ' + parsed.rejected.length + '건';
        $('#academic-errors').textContent = parsed.rejected.join(' / ');
        $('#academic-preview-list').innerHTML = pending.map((e, i) => `<label class="academic-preview-row"><input type="checkbox" data-academic-index="${i}" checked><span><b>${esc(e.title)}</b><small>${esc(eventRange(e))}</small></span></label>`).join('') || '<p class="note">추가할 새 일정이 없습니다.</p>';
        $('#academic-register').disabled = pending.length === 0;
        preview.showModal();
    };
    $('#academic-cancel').onclick = () => preview.close();
    $('#academic-register').onclick = function () {
        let count = 0;
        const existing = {};
        for (const e of events)
            if (e.kind === 'academic')
                existing[academicKey(e)] = true;
        for (const box of $$('[data-academic-index]:checked')) {
            const e = pending[Number(box.dataset.academicIndex)];
            if (!e || existing[academicKey(e)])
                continue;
            existing[academicKey(e)] = true;
            events.push({ ...e, id: String(uid()) });
            count++;
        }
        preview.close();
        $('#academic-result').textContent = count + '건의 학사일정을 등록했습니다.';
        input.value = '';
        renderAll();
    };
    $('#academic-clear').onclick = function () {
        if (!confirm('가져온 학사일정만 모두 삭제할까요? 개인 일정과 과제는 유지됩니다.'))
            return;
        events = events.filter(e => e.kind !== 'academic');
        renderAll();
        $('#academic-result').textContent = '가져온 학사일정을 삭제했습니다.';
    };
}
let widgetMonth = new Date();
function currentAcademicTerm() {
    const now = new Date(), month = now.getMonth() + 1, year = now.getFullYear();
    // 1~2월은 직전 학년도 2학기. 등록된 개강일이 있으면 우선 반영.
    let term = month <= 2 ? (year - 1) + '-2' : year + '-' + (month <= 8 ? '1' : '2');
    let latest = '';
    for (const e of events) {
        if (e.kind !== 'academic' || e.date > dateISO(now) || e.date <= latest)
            continue;
        const m = e.title.match(/([12])학기\s*개강/);
        if (m && e.date.slice(0, 4) === String(year)) {
            latest = e.date;
        }
    }
    if (latest) {
        for (const e of events) {
            const m = e.title.match(/([12])학기\s*개강/);
            if (e.kind === 'academic' && e.date === latest && m)
                term = e.date.slice(0, 4) + '-' + m[1];
        }
    }
    return term;
}
function makeWidgetCard(id, title, pageId, body) {
    const card = document.createElement('div');
    card.className = 'card extra-widget-card';
    card.innerHTML = '<div class="heading"><h2>' + title + '</h2><button class="btn widget-open-page" type="button">자세히 ›</button></div>' + body;
    card.querySelector('.widget-open-page').onclick = () => page(pageId);
    card.id = id;
    return card;
}
// 오늘의 학습 현황: 기존 배열에서 필요한 정보만 계산합니다.
function widgetGpaTrend() {
    const terms = Object.keys(semesterGrades).sort();
    const values = [];
    for (const term of terms) {
        const r = semesterResult(semesterGrades[term]);
        if (r.credits)
            values.push({ term: term, gpa: Number(r.gpa) });
    }
    if (!values.length)
        return '<div class="widget-gpa-trend"><small>학기별 성적을 등록하면 변화 그래프가 표시됩니다.</small></div>';
    const w = 280, left = 22, right = 258, top = 20, bottom = 104;
    const x = i => values.length === 1 ? w / 2 : left + i * (right - left) / (values.length - 1);
    const y = v => bottom - (bottom - top) * v / 4.5;
    let points = '', dots = '';
    for (let i = 0; i < values.length; i++) {
        const r = values[i];
        points += x(i) + ',' + y(r.gpa) + ' ';
        dots += `<circle cx="${x(i)}" cy="${y(r.gpa)}" r="3.5" fill="#3975e5"><title>${esc(semesterLabel(r.term))} ${r.gpa.toFixed(2)}</title></circle>`;
    }
    return `<div class="widget-gpa-trend"><small>학기별 평점 변화</small><svg role="img" aria-label="학기별 평점 변화" viewBox="0 0 280 126"><path d="M22 20H258 M22 62H258 M22 104H258" fill="none" stroke="var(--border)"/><polyline points="${points}" stroke="#3975e5" stroke-width="2.5" fill="none"/>${dots}<text x="22" y="120" font-size="10" fill="var(--muted)">${esc(values[0].term)}</text><text x="258" y="120" text-anchor="end" font-size="10" fill="var(--muted)">${esc(values[values.length - 1].term)}</text></svg></div>`;
}
function renderTodaySummary() {
    const box = $('#widget-today-body');
    if (!box)
        return;
    const now = new Date(), day = (now.getDay() + 6) % 7, today = dateISO(now);
    let lessons = 0, remaining = 0, urgent = 0, unread = 0;
    for (const lesson of timetableClasses)
        if (lesson.day === day)
            lessons++;
    for (const task of tasks) {
        if (task.archived || task.done)
            continue;
        remaining++;
        if (task.due <= shift(3))
            urgent++;
    }
    for (const notice of notices)
        if (!notice.archived && !notice.read)
            unread++;
    const stats = [['오늘 수업', lessons, 'timetable', '개'], ['미완료 과제·시험', remaining, 'courses', '건'], ['마감 임박·초과', urgent, 'courses', '건'], ['읽지 않은 공지', unread, 'notices', '건']];
    box.innerHTML = stats.map((v, i) => `<button type="button" class="today-stat ${i === 2 && v[1] ? 'urgent' : ''}" data-stat="${i}" data-summary-page="${v[2]}"><span>${v[0]}</span><strong>${v[1]}<small>${v[3]}</small></strong><span class="stat-link" aria-hidden="true">상세 보기 →</span></button>`).join('');
    for (const button of box.querySelectorAll('[data-summary-page]'))
        button.onclick = () => {
            const label = button.querySelector('span').textContent;
            if (button.dataset.summaryPage === 'courses') {
                $('#task-search').value = '';
                $('#task-course').value = 'all';
                $('#task-archive').value = 'active';
                $('#task-status').value = 'pending';
                $('#task-urgent-only').checked = label === '마감 임박·초과';
            }
            if (button.dataset.summaryPage === 'timetable') {
                const day = (new Date().getDay() + 6) % 7;
                timetableDetailDay = day < 5 ? day : 'all';
            }
            if (button.dataset.summaryPage === 'notices') {
                $('#notice-search').value = '';
                $('#notice-filter').selectedIndex = 0;
                $('#notice-course').value = 'all';
                $('#notice-archive').value = 'active';
                $('#notice-read-filter').value = 'unread';
            }
            page(button.dataset.summaryPage);
        };
}
function renderExtraWidgets() {
    renderTodaySummary();
    const grades = $('#widget-grade-body');
    if (grades) {
        const term = currentAcademicTerm(), current = semesterResult(semesterGrades[term] || []);
        let credits = 0, points = 0;
        for (const key in semesterGrades) {
            const r = semesterResult(semesterGrades[key]);
            credits += r.credits;
            points += r.points;
        }
        grades.innerHTML = `<div class="widget-gpa-box"><small>${esc(semesterLabel(term))} 평균 평점</small><strong>${current.credits ? current.gpa : '—'}</strong><span>${current.credits ? current.credits + '학점' : '등록된 성적 없음'}</span></div><div class="widget-gpa-box cumulative"><small>전체 학기 누적 평점</small><strong>${credits ? (points / credits).toFixed(2) : '—'}</strong><span>${credits}학점 · 4.5 만점</span></div>${widgetGpaTrend()}`;
    }
    const noticeBox = $('#widget-notice-body');
    if (noticeBox) {
        const sorted = notices.filter(n => !n.archived).sort((a, b) => b.date.localeCompare(a.date));
        let unread = 0;
        for (const n of sorted)
            if (!n.read)
                unread++;
        $('#widget-notice-count').textContent = '읽지 않음 ' + unread + '건';
        noticeBox.innerHTML = sorted.length ? sorted.map(n => `<button class="widget-notice-row ${n.read ? 'is-read' : ''}" data-widget-notice="${esc(n.id)}"><b>${n.read ? '' : '<span class="unread-dot"></span> '}${esc(n.title)}</b><small>${esc([noticeCourseName(n), n.category, n.date].filter(Boolean).join(' · '))}</small></button>`).join('') : '<div class="empty">등록된 공지사항이 없습니다.</div>';
        for (const b of noticeBox.querySelectorAll('[data-widget-notice]'))
            b.onclick = function () {
                for (const n of notices)
                    if (String(n.id) === b.dataset.widgetNotice) {
                        n.read = true;
                        renderNotices();
                        saveCM();
                        openModal(n.title, `<p style="white-space:pre-wrap;line-height:1.9">${esc(n.body)}</p><p class="note">${esc(n.date)}</p>`, null);
                        break;
                    }
            };
    }
    const grid = $('#widget-calendar-grid');
    if (grid) {
        const y = widgetMonth.getFullYear(), m = widgetMonth.getMonth();
        $('#widget-calendar-label').textContent = y + '년 ' + (m + 1) + '월';
        // 요일별 열을 구분하고 일요일과 토요일에 별도 색상을 적용합니다.
        const weekNames = ['일', '월', '화', '수', '목', '금', '토'];
        let html = '';
        for (let i = 0; i < weekNames.length; i++) {
            html += '<span class="mini-weekday weekday-' + i + '">' + weekNames[i] + '</span>';
        }
        for (let i = 0; i < new Date(y, m, 1).getDay(); i++)
            html += '<span class="mini-blank" aria-hidden="true"></span>';
        for (let d = 1; d <= new Date(y, m + 1, 0).getDate(); d++) {
            const iso = dateISO(new Date(y, m, d));
            let academic = false, other = false;
            for (const e of events)
                if (eventOnDate(e, iso)) {
                    if (e.kind === 'academic')
                        academic = true;
                    else
                        other = true;
                }
            for (const t of tasks)
                if (!t.archived && t.due === iso)
                    other = true;
            html += `<button type="button" class="mini-day weekday-${new Date(y, m, d).getDay()} ${iso === dateISO(new Date()) ? 'today' : ''} ${(new Date(y, m, d).getDay() === 0 || publicHoliday(iso)) ? 'calendar-sunday' : ''}" data-widget-date="${iso}" aria-label="${iso} ${weekNames[new Date(y, m, d).getDay()]}요일">${d}<span class="mini-dots">${academic ? '<i class="academic-dot"></i>' : ''}${other ? '<i></i>' : ''}</span></button>`;
        }
        grid.innerHTML = html;
        for (const b of grid.querySelectorAll('[data-widget-date]'))
            b.onclick = () => {
                selected = b.dataset.widgetDate;
                calDate = new Date(selected + 'T00:00:00');
                calendarViewFilter = 'all';
                page('calendar');
            };
        const today = dateISO(new Date());
        const upcoming = events.filter(e => e.kind === 'academic' && (e.end || e.date) >= today).sort((a, b) => a.date.localeCompare(b.date));
        $('#widget-academic-list').innerHTML = upcoming.length ? upcoming.map(e => `<div class="widget-academic-row"><b>${esc(e.title)}</b><small>${esc(eventRange(e))}</small></div>`).join('') : '<p class="note">예정된 학사일정이 없습니다.</p>';
    }
    renderAdaptiveWidgets();
}
// 날짜 기준 통계: 완료 기록을 삭제하지 않습니다.
function inProgressPeriod(task, period) {
    if (period === 'all')
        return true;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const start = new Date(today), end = new Date(today);
    if (period === 'week') {
        start.setDate(today.getDate() - (today.getDay() + 6) % 7);
        end.setTime(start.getTime());
        end.setDate(start.getDate() + 6);
    }
    else {
        start.setDate(1);
        end.setMonth(end.getMonth() + 1, 0);
    }
    return task.due >= dateISO(start) && task.due <= dateISO(end);
}
function archiveMatches(item, filter) {
    return filter === 'all' || (filter === 'archived' ? !!item.archived : !item.archived);
}
$('#task-archive').onchange = renderCourses;
$('#notice-archive').onchange = renderNotices;
$$('[data-course-period]').forEach(b => b.onclick = () => {
    coursePeriod = b.dataset.coursePeriod;
    $$('[data-course-period]').forEach(x => x.classList.toggle('sel', x === b));
    renderOverview();
});
// 월력요항 및 2026년 공휴일 제도 개정 반영: 지원 연도만 표시
function publicHoliday(iso) {
    const dates = {
        '2026': { '01-01': '신정', '02-16': '설 연휴', '02-17': '설날', '02-18': '설 연휴', '03-01': '삼일절', '03-02': '대체공휴일', '05-01': '노동절', '05-05': '어린이날', '05-24': '부처님오신날', '05-25': '대체공휴일', '06-03': '지방선거', '06-06': '현충일', '07-17': '제헌절', '08-15': '광복절', '08-17': '대체공휴일', '09-24': '추석 연휴', '09-25': '추석', '09-26': '추석 연휴', '10-03': '개천절', '10-05': '대체공휴일', '10-09': '한글날', '12-25': '성탄절' },
        '2027': { '01-01': '신정', '02-06': '설 연휴', '02-07': '설날', '02-08': '설 연휴', '02-09': '대체공휴일', '03-01': '삼일절', '05-01': '노동절', '05-03': '대체공휴일', '05-05': '어린이날', '05-13': '부처님오신날', '06-06': '현충일', '07-17': '제헌절', '07-19': '대체공휴일', '08-15': '광복절', '08-16': '대체공휴일', '09-14': '추석 연휴', '09-15': '추석', '09-16': '추석 연휴', '10-03': '개천절', '10-04': '대체공휴일', '10-09': '한글날', '10-11': '대체공휴일', '12-25': '성탄절', '12-27': '대체공휴일' }
    };
    return (dates[iso.slice(0, 4)] || {})[iso.slice(5)] || '';
}
// SVG 그래프: 배열, 반복문, 좌표 계산과 DOM 출력. 외부 라이브러리 없음.
function renderGpaChart(results) {
    const box = $('#gpa-chart');
    if (!box)
        return;
    const data = results.filter(r => r.credits > 0).sort((a, b) => a.term.localeCompare(b.term));
    if (!data.length) {
        box.innerHTML = '<p class="empty">평점 반영 과목을 입력하면 그래프가 표시됩니다.</p>';
        return;
    }
    const w = Math.max(520, data.length * 110 + 80), h = 275, left = 48, right = 30, top = 24, bottom = 222;
    const x = i => data.length === 1 ? w / 2 : left + i * (w - left - right) / (data.length - 1);
    const y = v => bottom - v / 4.5 * (bottom - top);
    let svg = `<svg role="img" aria-label="학기별 평균 평점 그래프" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">`;
    for (const v of [0, 1, 2, 3, 4, 4.5])
        svg += `<line class="gridline" x1="${left}" y1="${y(v)}" x2="${w - right}" y2="${y(v)}"/><text x="${left - 8}" y="${y(v) + 4}" text-anchor="end" font-size="12" fill="#667085">${v.toFixed(1)}</text>`;
    let points = '';
    for (let i = 0; i < data.length; i++)
        points += x(i) + ',' + y(Number(data[i].gpa)) + ' ';
    svg += `<polyline points="${points}" stroke="#3975ed" stroke-width="3" fill="none"/>`;
    for (let i = 0; i < data.length; i++) {
        const r = data[i], yy = y(Number(r.gpa));
        svg += `<circle cx="${x(i)}" cy="${yy}" r="5" fill="#3975ed"><title>${esc(semesterLabel(r.term))}: ${r.gpa}</title></circle><text x="${x(i)}" y="${yy - 10}" text-anchor="middle" font-size="13" font-weight="bold" fill="#2457b5">${r.gpa}</text><text x="${x(i)}" y="247" text-anchor="middle" font-size="12" fill="#667085">${esc(r.term)}</text>`;
    }
    box.innerHTML = svg + '</svg>';
}
// JSON 복원: Campus Mate 데이터만 허용하고 기존 저장값을 확인 후 교체합니다.
$('#cache-restore').onclick = () => $('#backup-file').click();
$('#backup-file').onchange = function () {
    const file = this.files[0];
    if (!file)
        return;
    this.value = '';
    const reader = new FileReader();
    reader.onerror = () => alert('백업 파일을 읽지 못했습니다.');
    reader.onload = function () {
        const keys = [CM_STORAGE_KEY, GRADE_STORAGE_KEY, 'campus-mate-dashboard-widgets-v2'];
        const pending = {}, previous = {};
        try {
            const data = JSON.parse(reader.result);
            if (!data || typeof data !== 'object' || Array.isArray(data))
                throw Error();
            for (const key of keys) {
                if (!(key in data))
                    continue;
                if (typeof data[key] !== 'string')
                    throw Error();
                const v = JSON.parse(data[key]);
                if (key === CM_STORAGE_KEY && (!v || v.version !== 1 || !['tasks', 'events', 'courses', 'notices', 'timetable'].every(k => Array.isArray(v[k]))))
                    throw Error();
                if (key === GRADE_STORAGE_KEY && (!v || typeof v !== 'object' || Array.isArray(v) || !Object.keys(v).every(k => /^\d{4}-[12]$/.test(k) && Array.isArray(v[k]))))
                    throw Error();
                if (key === keys[2] && !Array.isArray(v))
                    throw Error();
                pending[key] = data[key];
            }
            if (!Object.keys(pending).length)
                throw Error();
        }
        catch (e) {
            alert('유효한 Campus Mate 백업 파일이 아닙니다. 기존 데이터는 유지됩니다.');
            return;
        }
        if (!confirm('백업에 포함된 학습정보와 위젯 설정을 복원할까요? 해당 기존 데이터는 교체됩니다. 먼저 현재 데이터를 백업하는 것을 권장합니다.'))
            return;
        try {
            for (const key in pending)
                previous[key] = localStorage.getItem(key);
            for (const key in pending)
                localStorage.setItem(key, pending[key]);
        }
        catch (e) {
            for (const key in previous) {
                try {
                    if (previous[key] === null)
                        localStorage.removeItem(key);
                    else
                        localStorage.setItem(key, previous[key]);
                }
                catch (err) {
                    console.warn(err);
                }
            }
            alert('복원 중 저장 오류가 발생했습니다.');
            return;
        }
        location.reload();
    };
    reader.readAsText(file);
};
// ── 초기 실행: 저장된 상태를 화면에 반영 ──
sidebarState();
setupAcademicImport();
renderAll();
// 크기별 요약: 기존 상세 화면은 유지하고 작은 위젯에는 핵심 정보만 표시합니다.
function renderAdaptiveWidgets() {
    const today = dateISO(new Date());
    function panel(id, name) {
        const shell = document.querySelector('#overview [data-widget="' + id + '"]');
        if (!shell)
            return null;
        const content = shell.querySelector('.widget-content');
        let node = content.querySelector('.' + name);
        if (!node) {
            node = document.createElement('div');
            node.className = name;
            content.append(node);
        }
        return node;
    }
    function rows(items, empty) {
        let html = '';
        for (const item of items)
            html += '<div class="adaptive-row"><b title="' + esc(item[0]) + '">' + esc(item[0]) + '</b><small>' + esc(item[1]) + '</small></div>';
        return html || '<p class="note">' + esc(empty) + '</p>';
    }
    let box = panel('progress', 'adaptive-progress');
    if (box) {
        let done = 0, remaining = 0, overdue = 0;
        for (const t of tasks)
            if (inProgressPeriod(t, mode)) {
                if (t.done)
                    done++;
                else {
                    remaining++;
                    if (t.due < today)
                        overdue++;
                }
            }
        box.innerHTML = '<div><small>완료</small><strong>' + done + '</strong></div><div><small>미완료</small><strong>' + remaining + '</strong></div><div><small>기한 초과</small><strong>' + overdue + '</strong></div>';
    }
    box = panel('timetable', 'adaptive-small');
    if (box) {
        const day = (new Date().getDay() + 6) % 7, list = [];
        const lessons = timetableClasses.filter(c => c.day === day).sort((a, b) => a.start.localeCompare(b.start));
        for (const c of lessons)
            list.push([c.name, c.start + ' ~ ' + c.end + (c.room ? ' · ' + c.room : '')]);
        box.innerHTML = '<span class="adaptive-kicker">오늘 수업 ' + list.length + '개</span>' + rows(list, '오늘은 등록된 수업이 없습니다.');
    }
    box = panel('academic', 'adaptive-small');
    if (box) {
        const list = [];
        for (const e of events)
            if (e.kind === 'academic' && eventOnDate(e, today))
                list.push([e.title, eventRange(e)]);
        box.innerHTML = '<span class="adaptive-kicker">오늘의 학사일정</span>' + rows(list, '오늘은 학사일정이 없습니다.');
    }
    box = panel('notices', 'adaptive-small');
    if (box) {
        let count = 0;
        for (const n of notices)
            if (!n.archived && !n.read)
                count++;
        box.innerHTML = '<strong class="adaptive-number">' + count + '<small>건</small></strong><p class="note">읽지 않은 공지사항</p>';
    }
    box = panel('assignments', 'adaptive-small');
    const pending = tasks.filter(t => !t.archived && !t.done).sort((a, b) => a.due.localeCompare(b.due));
    if (box)
        box.innerHTML = '<strong class="adaptive-number">' + pending.length + '<small>건</small></strong><p class="note">남은 과제·시험</p>';
    box = panel('assignments', 'adaptive-medium');
    if (box) {
        const list = [];
        for (const t of pending)
            if (t.due <= shift(7))
                list.push([t.name, t.course + ' · ' + t.due]);
        box.innerHTML = rows(list, '7일 이내 마감 예정 또는 초과 과제가 없습니다.');
    }
    // 큰 공지 위젯에서는 과목 단위로 구분합니다. 기존 열기 이벤트는 유지합니다.
    const noticeBox = $('#widget-notice-body');
    if (noticeBox) {
        const shell = noticeBox.closest('.widget-shell');
        if (shell) {
            const buttons = Array.from(noticeBox.querySelectorAll('[data-widget-notice]'));
            for (const label of noticeBox.querySelectorAll('.adaptive-notice-group'))
                label.remove();
            if (shell.dataset.detail === 'large') {
                const groups = {};
                const keys = [];
                for (const b of buttons) {
                    let name = '기타';
                    for (const n of notices)
                        if (String(n.id) === b.dataset.widgetNotice) {
                            name = noticeCourseName(n) || '기타';
                            break;
                        }
                    const key = 'course:' + name;
                    if (!groups[key]) {
                        groups[key] = [];
                        keys.push(key);
                    }
                    groups[key].push(b);
                }
                for (const key of keys) {
                    const label = document.createElement('h3');
                    label.className = 'adaptive-notice-group';
                    label.textContent = key.slice(7);
                    noticeBox.append(label);
                    for (const b of groups[key])
                        noticeBox.append(b);
                }
            }
            else {
                buttons.sort((a, b) => {
                    let da = '', db = '';
                    for (const n of notices) {
                        if (String(n.id) === a.dataset.widgetNotice)
                            da = n.date;
                        if (String(n.id) === b.dataset.widgetNotice)
                            db = n.date;
                    }
                    return db.localeCompare(da);
                });
                for (const b of buttons)
                    noticeBox.append(b);
            }
        }
    }
}
// ── 대시보드 위젯: 교재 중심 구현 ──
(() => {
    const storageKey = 'campus-mate-dashboard-widgets-v2';
    const overview = $('#overview');
    const top = overview.querySelector('.topcards').children;
    const definitions = [
        ['today', '오늘의 학습 현황', makeWidgetCard('widget-today-card', '오늘의 학습 현황', 'courses', '<div id="widget-today-body" class="today-stats"></div>'), 8, 200],
        ['progress', '과제 완료 현황', top[0], 4, 200],
        ['upcoming', '다가오는 일정', top[2], 8, 380],
        ['courses', '과목별 과제 완료율', top[1], 4, 380],
        ['timetable', '주간 시간표', overview.querySelector('.timetable-panel'), 12, 380],
        ['assignments', '과제 / 시험 한눈에', overviewAssignmentCard, 8, 380],
        ['notices', '공지사항', makeWidgetCard('widget-notice-card', '공지사항', 'notices', '<p class="note" id="widget-notice-count"></p><div id="widget-notice-body" class="widget-inner-scroll"></div>'), 4, 380],
        ['academic', '학사 달력', makeWidgetCard('widget-calendar-card', '학사 달력', 'calendar', '<div class="widget-inner-scroll"><div class="mini-cal-top"><button class="btn" id="widget-prev-month">‹</button><b id="widget-calendar-label"></b><button class="btn" id="widget-next-month">›</button></div><div id="widget-calendar-grid" class="mini-calendar"></div><p class="note">● 학사일정　<span style="color:#3975ed">● 개인 일정·과제</span></p><h3>다가오는 학사일정</h3><div id="widget-academic-list"></div></div>'), 8, 380],
        ['gpa', '현재 학기 · 누적 평점', makeWidgetCard('widget-grade-card', '현재 학기 · 누적 평점', 'grades', '<div id="widget-grade-body" class="widget-inner-scroll"></div>'), 4, 380],
        ['shortcuts', '빠른 바로가기', overview.querySelector('.actions'), 4, 200]
    ];
    const blankLimit = 12;
    for (let i = 1; i <= blankLimit; i++) {
        const blank = document.createElement('div');
        blank.className = 'widget-blank-content';
        definitions.push(['blank-' + i, '빈 공간', blank, 4, 200]);
    }
    const widths = [4, 8, 12], heights = [200, 380, 560, 740];
    function defaults() {
        const order = [
            ['today', 8, 200, true],
            ['progress', 4, 200, true],
            ['upcoming', 8, 380, true],
            ['courses', 4, 380, true],
            ['timetable', 12, 380, true],
            ['assignments', 8, 380, true],
            ['notices', 4, 380, true],
            ['academic', 8, 380, true],
            ['gpa', 4, 380, true],
            ['shortcuts', 4, 200, true],
            ['blank-1', 8, 200, false]
        ];
        const result = [];
        for (const [id, span, height, visible] of order)
            result.push({ id, span, height, visible });
        for (const d of definitions) {
            if (!result.find(item => item.id === d[0]))
                result.push({ id: d[0], span: d[3], height: d[4], visible: !d[0].startsWith('blank-') && !['blank-1'].includes(d[0]) });
        }
        return result;
    }
    let layout = defaults(), editing = false, gesture = null;
    try {
        const saved = JSON.parse(localStorage.getItem(storageKey));
        if (Array.isArray(saved)) {
            const result = [];
            // 저장된 항목을 순서대로 읽고, 누락된 기본 항목을 추가합니다.
            for (const x of saved) {
                if (!x)
                    continue;
                for (const base of layout) {
                    if (base.id !== x.id || findItem(result, x.id))
                        continue;
                    if (Number.isFinite(x.span))
                        base.span = nearest(widths, x.span, 4);
                    if (heights.indexOf(x.height) >= 0)
                        base.height = x.height;
                    else if (x.height === 'compact')
                        base.height = 200;
                    else if (x.height === 'tall')
                        base.height = 560;
                    base.visible = x.visible !== false;
                    result.push(base);
                }
            }
            for (const base of layout) {
                if (!findItem(result, base.id)) {
                    if (base.id === 'today')
                        result.unshift(base);
                    else
                        result.push(base);
                }
            }
            layout = result;
            for (const item of layout) {
                // 작은 크기도 허용합니다.
            }
        }
    }
    catch (e) {
        console.warn('위젯 설정 불러오기 실패', e);
    }
    const toolbar = document.createElement('div');
    toolbar.className = 'widget-toolbar';
    toolbar.id = 'widget-toolbar';
    toolbar.hidden = true;
    toolbar.innerHTML = `<p class="note" id="widget-status" aria-live="polite"></p>
    <div class="widget-toolbar-actions"><button class="btn" id="widget-reset" type="button" hidden>기본 배치 복원</button><button class="btn primary" id="widget-add" type="button" hidden>＋ 위젯 추가</button></div>
    <div id="widget-gallery" class="widget-gallery" hidden></div>`;
    overview.prepend(toolbar);
    const grid = document.createElement('div');
    grid.className = 'widget-grid';
    overview.append(grid);
    // 교재 7·8장: 일반 객체로 위젯 DOM 관리
    const shells = {};
    function findItem(items, id) {
        for (let i = 0; i < items.length; i++) {
            if (items[i].id === id)
                return items[i];
        }
        return null;
    }
    function widgetName(id) {
        for (const d of definitions)
            if (d[0] === id)
                return d[1];
        return id;
    }
    function clearDropMarks() {
        for (const id in shells)
            shells[id].classList.remove('drop-before', 'drop-after');
    }
    const empty = document.createElement('div');
    empty.className = 'widget-empty';
    empty.textContent = '표시 중인 위젯이 없습니다. 위젯 편집에서 필요한 항목을 추가하세요.';
    // 교재 6장: 조건문과 반복문으로 가장 가까운 크기 찾기
    function nearest(values, n, minimum) {
        let best = values[values.length - 1];
        for (let i = 0; i < values.length; i++) {
            if (values[i] >= minimum && Math.abs(values[i] - n) < Math.abs(best - n))
                best = values[i];
        }
        return best;
    }
    // 교재 12장: 웹 스토리지에 배치 저장
    function persist() {
        try {
            localStorage.setItem(storageKey, JSON.stringify(layout));
        }
        catch (e) {
            toolbar.hidden = false;
            $('#widget-status').textContent = '위젯 설정을 저장하지 못했습니다.';
        }
    }
    // 교재 8장: DOM의 style 속성으로 크기 변경
    // 가로 12칸, 세로 20px 단위: 높이가 다른 위젯 아래에도 배치할 수 있습니다.
    function gridSpan(item) {
        if (window.innerWidth <= 820)
            return 12;
        if (window.innerWidth <= 1200)
            return item.span === 12 ? 12 : 6;
        return item.span;
    }
    function rowSpan(item) {
        return (item.height + 20) / 20;
    }
    function apply(item) {
        const shell = shells[item.id];
        const span = gridSpan(item);
        shell.style.gridColumn = window.innerWidth <= 820 ? '1 / -1' : 'span ' + span;
        shell.style.gridRow = window.innerWidth <= 820 ? 'auto' : 'span ' + rowSpan(item);
        shell.style.height = item.height + 'px';
        shell.dataset.height = item.height;
        shell.dataset.span = span;
        shell.dataset.detail = item.height === 200 ? 'small' : item.height === 380 ? 'medium' : 'large';
    }
    window.addEventListener('resize', function () {
        for (const item of layout)
            apply(item);
        renderAdaptiveWidgets();
    });
    function refresh(save = true) {
        grid.classList.toggle('editing', editing);
        for (const item of layout) {
            const shell = shells[item.id];
            shell.hidden = !item.visible;
            apply(item);
            grid.append(shell);
        }
        empty.hidden = layout.some(x => x.visible && !x.id.startsWith('blank-')) || editing;
        grid.append(empty);
        $('#widget-edit-label').textContent = editing ? '편집 완료' : '위젯 편집';
        $('#widget-edit').setAttribute('aria-pressed', String(editing));
        toolbar.hidden = !editing;
        $('#widget-reset').hidden = !editing;
        $('#widget-add').hidden = !editing;
        const gallery = $('#widget-gallery');
        gallery.replaceChildren();
        // 여러 빈 공간을 추가할 수 있지만 목록에는 하나의 버튼만 표시합니다.
        let freeBlank = null;
        for (const item of layout) {
            if (item.id.startsWith('blank-') && !item.visible) {
                freeBlank = item;
                break;
            }
        }
        if (freeBlank) {
            const button = document.createElement('button');
            button.className = 'btn';
            button.type = 'button';
            button.textContent = '＋ 빈 공간 추가';
            button.onclick = function () {
                freeBlank.visible = true;
                freeBlank.span = 4;
                freeBlank.height = 200;
                layout.splice(layout.indexOf(freeBlank), 1);
                layout.push(freeBlank);
                refresh();
            };
            gallery.append(button);
        }
        for (const item of layout) {
            if (item.visible || item.id.startsWith('blank-'))
                continue;
            const button = document.createElement('button');
            button.className = 'btn';
            button.type = 'button';
            button.textContent = '＋ ' + widgetName(item.id);
            button.onclick = () => {
                item.visible = true;
                refresh();
            };
            gallery.append(button);
        }
        $('#widget-add').disabled = !gallery.children.length;
        if (!editing || !gallery.children.length)
            gallery.hidden = true;
        $('#widget-status').textContent = editing ? '가운데를 잡아 이동 · 끝을 당겨 크기 조절 · − 버튼으로 숨기기 · 위젯 추가에서 빈 공간 만들기' : '';
        renderAdaptiveWidgets();
        if (save)
            persist();
    }
    // 교재 9장 이벤트 처리 원리. 터치 지원과 드래그 안정성을 위해
    // 마우스 이벤트 대신 Pointer Events를 유지합니다.
    // 배열과 반복문으로 실제 dense 격자와 같은 순서의 빈 칸을 찾습니다.
    function packedPositions(items) {
        const cells = [], positions = {};
        for (const item of items) {
            if (!item.visible || (window.innerWidth <= 1200 && !editing && item.id.startsWith('blank-')))
                continue;
            const w = gridSpan(item), h = rowSpan(item);
            let found = false;
            for (let y = 0; !found; y++) {
                for (let x = 0; x <= 12 - w; x++) {
                    let free = true;
                    for (let r = y; r < y + h && free; r++) {
                        for (let c = x; c < x + w; c++) {
                            if (cells[r] && cells[r][c]) {
                                free = false;
                                break;
                            }
                        }
                    }
                    if (!free)
                        continue;
                    for (let r = y; r < y + h; r++) {
                        if (!cells[r])
                            cells[r] = [];
                        for (let c = x; c < x + w; c++)
                            cells[r][c] = true;
                    }
                    positions[item.id] = { x: x, y: y };
                    found = true;
                    break;
                }
            }
        }
        return positions;
    }
    function closestPlacement(g, e) {
        const rect = grid.getBoundingClientRect();
        const gap = parseFloat(getComputedStyle(grid).columnGap) || 0;
        const unit = (rect.width + gap) / 12;
        const x = g.rect.left + e.clientX - g.x, y = g.rect.top + e.clientY - g.y;
        const rest = layout.filter(item => item !== g.item);
        let best = null;
        for (let i = 0; i <= rest.length; i++) {
            const candidate = rest.slice();
            candidate.splice(i, 0, g.item);
            const pos = packedPositions(candidate)[g.item.id];
            if (!pos)
                continue;
            const left = rect.left + pos.x * unit, top = rect.top + pos.y * 20;
            const distance = Math.hypot(left - x, top - y);
            // 동점이면 기존 순서와 가까운 위치를 유지합니다.
            const change = Math.abs(i - layout.indexOf(g.item));
            if (!best || distance < best.distance - 0.01 || (Math.abs(distance - best.distance) < 0.01 && change < best.change)) {
                best = { index: i, left: left, top: top, distance: distance, change: change };
            }
        }
        return best;
    }
    function start(e, item, shell, kind) {
        if (!editing || gesture || e.button !== 0)
            return;
        e.preventDefault();
        e.stopPropagation();
        const rect = shell.getBoundingClientRect(), gridRect = grid.getBoundingClientRect();
        const ghost = document.createElement('div');
        ghost.className = 'widget-gesture-preview';
        ghost.textContent = widgetName(item.id);
        document.body.append(ghost);
        ghost.style.left = rect.left + 'px';
        ghost.style.top = rect.top + 'px';
        ghost.style.width = rect.width + 'px';
        ghost.style.height = rect.height + 'px';
        gesture = { id: e.pointerId, item, shell, kind, rect, gridRect, x: e.clientX, y: e.clientY, span: item.span, height: item.height, ghost, target: null, after: false, moved: false };
        shell.classList.add('widget-manipulating');
        shell.setPointerCapture(e.pointerId);
    }
    function move(e) {
        const g = gesture;
        if (!g || g.id !== e.pointerId)
            return;
        e.preventDefault();
        const dx = e.clientX - g.x, dy = e.clientY - g.y;
        if (Math.abs(dx) + Math.abs(dy) > 5)
            g.moved = true;
        if (g.kind === 'move') {
            if (window.innerWidth > 820) {
                g.placement = closestPlacement(g, e);
                if (g.placement) {
                    g.ghost.style.left = g.placement.left + 'px';
                    g.ghost.style.top = g.placement.top + 'px';
                }
                return;
            }
            g.ghost.style.left = g.rect.left + dx + 'px';
            g.ghost.style.top = g.rect.top + dy + 'px';
            const others = [];
            for (const item of layout) {
                if (item.visible && item !== g.item && shells[item.id].getClientRects().length)
                    others.push({ item: item, shell: shells[item.id] });
            }
            let target = null, dist = Infinity;
            for (const o of others) {
                const r = o.shell.getBoundingClientRect();
                const d = Math.hypot(e.clientX - Math.max(r.left, Math.min(r.right, e.clientX)), e.clientY - Math.max(r.top, Math.min(r.bottom, e.clientY)));
                if (d < dist) {
                    dist = d;
                    target = o;
                }
            }
            clearDropMarks();
            g.target = target ? target.item : null;
            if (target) {
                const r = target.shell.getBoundingClientRect();
                g.after = e.clientY > r.bottom || (e.clientY >= r.top && e.clientX > r.left + r.width / 2);
                target.shell.classList.add(g.after ? 'drop-after' : 'drop-before');
            }
        }
        else {
            const gap = parseFloat(getComputedStyle(grid).columnGap) || 0;
            const unit = (g.gridRect.width + gap) / 12;
            const mobile = window.matchMedia('(max-width:820px)').matches;
            const min = window.matchMedia('(max-width:1200px)').matches ? 6 : 4;
            if (g.kind.includes('x') && !mobile)
                g.span = min === 6 ? ((g.rect.width + dx + gap) / unit >= 9 ? 12 : 4) : nearest(widths, (g.rect.width + dx + gap) / unit, min);
            if (g.kind.includes('y'))
                g.height = nearest(heights, g.rect.height + dy, 200);
            const w = mobile ? g.rect.width : unit * gridSpan({ span: g.span }) - gap;
            g.ghost.style.width = w + 'px';
            g.ghost.style.height = g.height + 'px';
            g.ghost.textContent = widgetName(g.item.id) + ' · ' + Math.round(w) + ' × ' + g.height;
        }
    }
    function finish(e, cancel = false) {
        const g = gesture;
        if (!g || g.id !== e.pointerId)
            return;
        gesture = null;
        g.ghost.remove();
        g.shell.classList.remove('widget-manipulating');
        clearDropMarks();
        if (g.shell.hasPointerCapture(e.pointerId))
            g.shell.releasePointerCapture(e.pointerId);
        if (!cancel && g.moved) {
            if (g.kind === 'move' && g.placement) {
                layout.splice(layout.indexOf(g.item), 1);
                layout.splice(g.placement.index, 0, g.item);
            }
            else if (g.kind === 'move' && g.target) {
                layout.splice(layout.indexOf(g.item), 1);
                layout.splice(layout.indexOf(g.target) + (g.after ? 1 : 0), 0, g.item);
            }
            else if (g.kind !== 'move') {
                g.item.span = g.span;
                g.item.height = g.height;
            }
            refresh();
        }
    }
    for (const [id, name, node] of definitions) {
        const shell = document.createElement('div');
        shell.className = 'widget-shell';
        shell.dataset.widget = id;
        if (id.startsWith('blank-'))
            shell.classList.add('widget-blank');
        const overlay = document.createElement('div');
        overlay.className = 'widget-move-zone';
        overlay.setAttribute('aria-label', name + ' 이동');
        overlay.title = '위젯을 잡고 이동';
        const grip = document.createElement('span');
        grip.className = 'widget-center-grip';
        grip.textContent = id.startsWith('blank-') ? '⠿ 빈 공간' : '⠿';
        overlay.append(grip);
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'widget-remove';
        remove.textContent = '−';
        remove.setAttribute('aria-label', name + ' 숨기기');
        remove.onclick = () => {
            findItem(layout, id).visible = false;
            refresh();
        };
        node.classList.add('widget-content');
        shell.append(node, overlay, remove);
        overlay.addEventListener('pointerdown', e => start(e, findItem(layout, id), shell, 'move'));
        for (const kind of ['x', 'y', 'xy']) {
            const h = document.createElement('div');
            h.className = 'widget-resize resize-' + kind;
            h.title = '끌어서 크기 조절';
            h.addEventListener('pointerdown', e => start(e, findItem(layout, id), shell, kind));
            shell.append(h);
        }
        shell.addEventListener('pointermove', move);
        shell.addEventListener('pointerup', finish);
        shell.addEventListener('pointercancel', e => finish(e, true));
        shell.addEventListener('lostpointercapture', e => finish(e, true));
        grid.append(shell);
        shells[id] = shell;
    }
    overview.querySelector('.topcards').remove();
    $('#widget-edit').onclick = () => {
        editing = !editing;
        refresh();
    };
    $('#widget-add').onclick = () => {
        $('#widget-gallery').hidden = !$('#widget-gallery').hidden;
    };
    $('#widget-reset').onclick = () => {
        if (confirm('위젯 배치만 기본값으로 복원할까요? 학습정보는 유지됩니다.')) {
            layout = defaults();
            refresh();
        }
    };
    refresh(false);
    $('#widget-prev-month').onclick = () => {
        widgetMonth = new Date(widgetMonth.getFullYear(), widgetMonth.getMonth() - 1, 1);
        renderExtraWidgets();
    };
    $('#widget-next-month').onclick = () => {
        widgetMonth = new Date(widgetMonth.getFullYear(), widgetMonth.getMonth() + 1, 1);
        renderExtraWidgets();
    };
    renderExtraWidgets();
})();
// 데이터 관리 메뉴: 기본 details 요소와 이벤트로 조작합니다.
const dataMenu = document.getElementById('data-menu');
document.addEventListener('click', function (e) {
    if (!dataMenu.contains(e.target) || e.target.closest('#cache-backup, #cache-restore, #cache-clear'))
        dataMenu.open = false;
});
document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && dataMenu.open) {
        dataMenu.open = false;
        dataMenu.querySelector('summary').focus();
    }
});
