import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, CalendarClock, HeartHandshake, Lock, MessageSquareText, Send, Trash2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useCurrentClass } from '../contexts/ClassContext';
import ClassGate from '../components/ClassGate';
import { markCounselSeen } from '../badges';
import {
  ONLINE_STATUS, STATUS, TOPICS, answerCounsel, cancelCounsel, modeOf, needsTeacher, postMessage, requestCounsel,
  sendChat, setOnlineStatus, useCounsel, useMessages, useMyChat,
} from '../counsel';
import { formatDateTime } from '../util/dates';

const MODE = { meet: '대면', online: '글 상담' };
const isChat = (c) => modeOf(c) === 'online' && c.id === `${c.classId}_${c.studentUid}`; // 학생의 1:1 대화 (주제 없음)
// 학생 화면은 목록 없이 '선생님과 1:1 대화' 하나 — 아래 StudentCounsel


// 채팅 입력: Enter = 보내기, Ctrl(⌘)+Enter·Shift+Enter = 줄바꿈
// 휴대폰·태블릿(마우스 없음)은 화면 키보드에 Ctrl이 없어서 Enter = 줄바꿈, 보내기는 버튼으로
const touchOnly = () => window.matchMedia?.('(hover: none) and (pointer: coarse)').matches;
function chatKeyDown(e, setText) {
  if (e.key !== 'Enter' || touchOnly()) return;
  if (e.nativeEvent.isComposing || e.keyCode === 229) return; // 한글 조합 중 Enter는 글자 확정만
  if (e.shiftKey) return;
  e.preventDefault();
  if (e.ctrlKey || e.metaKey) {
    const el = e.currentTarget;
    el.setRangeText('\n', el.selectionStart, el.selectionEnd, 'end');
    setText(el.value);
    return;
  }
  e.currentTarget.form?.requestSubmit();
}
const KeyHint = () => (touchOnly() ? null : <span className="muted small key-hint">Enter 보내기 · Ctrl+Enter 줄바꿈</span>);

function StatusTag({ c, viewer }) {
  if (modeOf(c) === 'online') {
    const s = c.status;
    // 학생에게는 '답변 왔어요'가 눈에 띄게
    if (viewer === 'student' && s === 'answered') return <span className="tag done">답변 왔어요</span>;
    return <span className={`tag ${s === 'done' ? 'muted-tag' : s === 'answered' ? 'done' : 'warn'}`}>{ONLINE_STATUS[s]}</span>;
  }
  const s = c.status;
  return <span className={`tag ${s === 'done' ? 'done' : s === 'scheduled' ? 'info-tag' : 'warn'}`}>{STATUS[s]}</span>;
}

// ── 글 상담 주고받은 글 ──
function Thread({ item, viewer }) {
  const { user } = useAuth();
  const msgs = useMessages(item.id);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const send = async (e) => {
    e.preventDefault();
    if (!text.trim() || busy) return;
    setBusy(true);
    setErr('');
    try {
      await postMessage(item, { by: viewer, uid: user.uid, text });
      setText('');
    } catch (e2) {
      setErr(`보내지 못했어요: ${e2.code ?? e2.message}`);
    } finally {
      setBusy(false);
    }
  };
  const all = [{ id: 'first', by: 'student', text: item.message, at: item.createdAt }, ...msgs];
  const who = (by) => (by === 'teacher' ? (viewer === 'teacher' ? '나 (선생님)' : '선생님') : (viewer === 'student' ? '나' : item.name));
  return (
    <div className="thread">
      <ul className="thread-list">
        {all.map((m) => (
          <li key={m.id} className={`bubble ${m.by} ${m.by === viewer ? 'mine' : ''}`}>
            <span className="bubble-who">{who(m.by)} · {formatDateTime(m.at)}</span>
            <p className="pre">{m.text}</p>
          </li>
        ))}
      </ul>
      {item.status === 'done' ? (
        <p className="muted small">마친 상담이에요. 학생이 다시 글을 쓰면 '답변 기다림'으로 다시 열려요. <button type="button" className="link-btn" onClick={() => setOnlineStatus(item.id, item.replied ? 'answered' : 'new')}>지금 다시 열기</button></p>
      ) : (
        <form className="thread-form" onSubmit={send}>
          <textarea rows={3} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => chatKeyDown(e, setText)}
            placeholder={viewer === 'teacher' ? '학생에게 답글 남기기' : '이어서 묻거나 더 하고 싶은 이야기'} aria-label={viewer === 'teacher' ? '답글' : '이어서 쓰기'} />
          <div className="row">
            <button className="btn primary small" disabled={busy || !text.trim()}><Send size={15} /> {viewer === 'teacher' ? '답글 남기기' : '보내기'}</button>
            <KeyHint />
            {err && <span className="error small">{err}</span>}
          </div>
        </form>
      )}
    </div>
  );
}

// ── 대면 상담: 교사 답변·상태 ──
function MeetReply({ item }) {
  const [status, setStatus] = useState(item.status);
  const [reply, setReply] = useState(item.reply ?? '');
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const save = async () => {
    setBusy(true);
    setSaved(false);
    try {
      await answerCounsel(item.id, { status, reply });
      setSaved(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="stack-sm">
      <textarea rows={3} value={reply} onChange={(e) => { setReply(e.target.value); setSaved(false); }} maxLength={2000}
        placeholder="학생에게 보일 답변 (예: 수요일 점심시간에 교무실로 와요)" aria-label="답변" />
      <div className="row">
        <select value={status} onChange={(e) => { setStatus(e.target.value); setSaved(false); }} aria-label="상태">
          {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <button className="btn small primary" onClick={save} disabled={busy}>{busy ? '저장 중…' : '저장'}</button>
        {saved && <span className="info small">저장했어요</span>}
      </div>
    </div>
  );
}

// ── 상담 하나 자세히 ──
function Detail({ item, viewer, onBack }) {
  const online = modeOf(item) === 'online';
  return (
    <section className="panel counsel-detail">
      <div className="panel-head">
        <button className="btn small" onClick={onBack}><ArrowLeft size={15} /> 목록</button>
        <div className="row">
          {viewer === 'teacher' && online && (
            item.status === 'done'
              ? <button className="btn small" onClick={() => setOnlineStatus(item.id, item.replied ? 'answered' : 'new')}>다시 열기</button>
              : <button className="btn small" onClick={() => setOnlineStatus(item.id, 'done')}>상담 마치기</button>
          )}
          {(viewer === 'teacher' || (item.status === 'new' && !item.replied)) && (
            <button className="btn small danger" onClick={async () => {
              if (!confirm(viewer === 'teacher' ? '이 상담을 지울까요? 주고받은 글도 모두 지워져요.' : '상담을 취소할까요?')) return;
              await cancelCounsel(item.id);
              onBack();
            }}><Trash2 size={14} /> {viewer === 'teacher' ? '삭제' : '취소'}</button>
          )}
        </div>
      </div>
      <h2 className="counsel-title">
        <span className={`tag ${online ? 'info-tag' : 'muted-tag'}`}>{MODE[modeOf(item)]}</span>
        {isChat(item) ? `${item.name} 학생과 1:1 대화` : online ? item.title : '대면 상담 신청'} <StatusTag c={item} viewer={viewer} />
      </h2>
      <p className="muted small">
        {viewer === 'teacher' && <b>{item.studentId} {item.name} · </b>}{isChat(item) ? '처음 쓴 날' : `주제: ${item.topic}`} · {formatDateTime(item.createdAt)}
        {!online && item.preferredTime && ` · 편한 시간: ${item.preferredTime}`}
      </p>
      {online ? <Thread item={item} viewer={viewer} /> : (
        <>
          <p className="pre counsel-body">{item.message}</p>
          {viewer === 'teacher' ? <MeetReply item={item} /> : item.reply && (
            <div className="reply"><span className="label-like">선생님 답변</span><p className="pre">{item.reply}</p></div>
          )}
        </>
      )}
    </section>
  );
}

// ── 목록 (게시판) ──
function Board({ items, viewer, onOpen, empty }) {
  if (!items.length) return <div className="empty"><HeartHandshake size={32} strokeWidth={1.5} /><p>{empty}</p></div>;
  return (
    <ul className="counsel-board">
      {items.map((c) => {
        const online = modeOf(c) === 'online';
        const attention = viewer === 'teacher' ? needsTeacher(c) : online && c.status === 'answered';
        return (
          <li key={c.id}>
            <button type="button" className={`board-row ${attention ? 'attention' : ''}`} onClick={() => onOpen(c.id)}>
              <span className={`tag ${online ? 'info-tag' : 'muted-tag'}`}>{MODE[modeOf(c)]}</span>
              <span className="board-main">
                <span className="board-title">{online ? (c.lastText ? `${c.lastBy === 'teacher' ? '나: ' : ''}${c.lastText}` : c.title) : `대면 상담 신청 · ${c.topic}`}</span>
                <span className="muted small">{viewer === 'teacher' ? `${c.studentId} ${c.name} · ` : ''}{online && !isChat(c) ? `${c.topic} · ` : ''}{formatDateTime(c.lastAt ?? c.updatedAt ?? c.createdAt)}</span>
              </span>
              <StatusTag c={c} viewer={viewer} />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

// ── 학생: 선생님과 1:1 대화 (목록 없이 대화창 하나) ──
function MeetCard({ c }) {
  return (
    <li className="meet-card">
      <div className="row"><b><CalendarClock size={15} /> 대면 상담 신청</b><span className="muted small">{c.topic} · {formatDateTime(c.createdAt)}</span><StatusTag c={c} viewer="student" /></div>
      <p className="pre">{c.message}</p>
      {c.preferredTime && <p className="muted small">편한 시간: {c.preferredTime}</p>}
      {c.reply && <div className="reply"><span className="label-like">선생님 답변</span><p className="pre">{c.reply}</p></div>}
      {c.status === 'new' && <div><button className="btn small danger" onClick={() => confirm('대면 상담 신청을 취소할까요?') && cancelCounsel(c.id)}><Trash2 size={14} /> 신청 취소</button></div>}
    </li>
  );
}

function MeetForm({ onDone }) {
  const { user, profile } = useAuth();
  const { classId } = useCurrentClass();
  const [topic, setTopic] = useState(TOPICS[0]);
  const [message, setMessage] = useState('');
  const [preferredTime, setPreferredTime] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const submit = async (e) => {
    e.preventDefault();
    if (!message.trim()) return setErr('하고 싶은 이야기를 적어 주세요.');
    setBusy(true);
    try {
      await requestCounsel({ classId, uid: user.uid, profile, topic, message, preferredTime });
      onDone();
    } catch (e2) {
      setErr(`신청하지 못했어요: ${e2.code ?? e2.message}`);
      setBusy(false);
    }
  };
  return (
    <form className="meet-form" onSubmit={submit}>
      <b><CalendarClock size={16} /> 대면 상담 신청</b>
      <label>주제<select value={topic} onChange={(e) => setTopic(e.target.value)} aria-label="주제">{TOPICS.map((t) => <option key={t}>{t}</option>)}</select></label>
      <label>하고 싶은 이야기<textarea rows={3} maxLength={2000} value={message} onChange={(e) => setMessage(e.target.value)} aria-label="대면 상담 내용" /></label>
      <label>편한 시간 <span className="muted small">(선택)</span><input value={preferredTime} onChange={(e) => setPreferredTime(e.target.value)} maxLength={100} placeholder="예: 수요일 점심시간" /></label>
      {err && <p className="error">{err}</p>}
      <div className="row"><button className="btn primary small" disabled={busy}>신청하기</button><button type="button" className="btn small" onClick={onDone}>닫기</button></div>
    </form>
  );
}

function StudentCounsel() {
  const { user, profile } = useAuth();
  const { classId } = useCurrentClass();
  const chat = useMyChat(classId, user.uid);
  const msgs = useMessages(chat?.id);
  const { items } = useCounsel({ isTeacher: false, uid: user.uid });
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [meetOpen, setMeetOpen] = useState(false);
  const end = useRef(null);

  const ms = (t) => t?.toMillis?.() ?? Date.now();
  const timeline = [
    ...(chat ? [{ key: 'first', kind: 'msg', by: 'student', text: chat.message, at: chat.createdAt }] : []),
    ...msgs.map((m) => ({ key: m.id, kind: 'msg', ...m })),
    ...items.filter((c) => modeOf(c) === 'meet').map((c) => ({ key: c.id, kind: 'meet', c, at: c.createdAt })),
  ].sort((x, y) => ms(x.at) - ms(y.at));
  useEffect(() => { end.current?.scrollIntoView?.({ block: 'end' }); }, [timeline.length]);
  // 상담 화면을 보고 있으면 새 답글 알림을 지움 (보는 중에 온 답글도)
  const at = (t) => t?.toMillis?.() ?? 0; // 아직 서버 시각이 없는 글은 0 (매번 바뀌지 않게)
  const latest = Math.max(0, ...timeline.map((x) => at(x.at)), ...items.map((c) => at(c.updatedAt)));
  useEffect(() => { markCounselSeen(user.uid); }, [user.uid, latest]);

  const send = async (e) => {
    e.preventDefault();
    if (!text.trim() || busy) return;
    setBusy(true);
    setErr('');
    try {
      await sendChat({ chat, classId, uid: user.uid, profile, text });
      setText('');
    } catch (e2) {
      setErr(`보내지 못했어요: ${e2.code ?? e2.message}`);
    } finally {
      setBusy(false);
    }
  };

  if (chat === undefined) return <div className="muted">불러오는 중…</div>;
  return (
    <section className="panel chat-panel">
      <div className="panel-head">
        <h2><HeartHandshake size={18} className="h-icon" /> 선생님과 1:1 상담</h2>
        {!meetOpen && <button className="btn small" onClick={() => setMeetOpen(true)}><CalendarClock size={15} /> 대면 상담 신청</button>}
      </div>
      <p className="muted small"><Lock size={13} /> 여기 쓴 글은 <b>선생님만</b> 볼 수 있어요. 친구들은 볼 수 없어요. 고민이 있으면 편하게 적어 보세요.</p>
      {meetOpen && <MeetForm onDone={() => setMeetOpen(false)} />}
      {timeline.length === 0 ? (
        <div className="empty chat-empty"><MessageSquareText size={32} strokeWidth={1.5} /><p>아직 나눈 이야기가 없어요. 아래에 첫 글을 써 보세요.</p></div>
      ) : (
        <ul className="thread-list chat-list">
          {timeline.map((x) => (x.kind === 'meet' ? <MeetCard key={x.key} c={x.c} /> : (
            <li key={x.key} className={`bubble ${x.by} ${x.by === 'student' ? 'mine' : ''}`}>
              <span className="bubble-who">{x.by === 'teacher' ? '선생님' : '나'} · {formatDateTime(x.at)}</span>
              <p className="pre">{x.text}</p>
            </li>
          )))}
          <li ref={end} aria-hidden="true" />
        </ul>
      )}
      <form className="thread-form chat-form" onSubmit={send}>
        <textarea rows={3} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => chatKeyDown(e, setText)} placeholder="선생님께 하고 싶은 이야기" aria-label="선생님께 보낼 글" />
        <div className="row">
          <button className="btn primary" disabled={busy || !text.trim()}><Send size={16} /> 보내기</button>
          <KeyHint />
          {chat?.status === 'new' && chat?.lastBy === 'student' && <span className="muted small">선생님이 읽고 답글을 남겨 줄 거예요.</span>}
          {err && <span className="error small">{err}</span>}
        </div>
      </form>
    </section>
  );
}

// ── 교사: 상담함 (게시판) ──
function TeacherCounsel() {
  const { classId } = useCurrentClass();
  const { items, loading } = useCounsel({ isTeacher: true, classId });
  const [filter, setFilter] = useState('todo');
  const [kind, setKind] = useState('all');
  const [openId, setOpenId] = useState(null);
  const opened = items.find((c) => c.id === openId);
  if (opened) return <Detail item={opened} viewer="teacher" onBack={() => setOpenId(null)} />;

  const byKind = items.filter((c) => kind === 'all' || modeOf(c) === kind);
  const groups = {
    todo: byKind.filter(needsTeacher),
    open: byKind.filter((c) => c.status !== 'done'),
    done: byKind.filter((c) => c.status === 'done'),
    all: byKind,
  };
  // 최근에 글이 오간 순
  const shown = [...groups[filter]].sort((a, b) => ((b.lastAt ?? b.updatedAt ?? b.createdAt)?.toMillis?.() ?? 0) - ((a.lastAt ?? a.updatedAt ?? a.createdAt)?.toMillis?.() ?? 0));

  return (
    <section className="panel">
      <div className="panel-head">
        <h2><HeartHandshake size={18} className="h-icon" /> 상담함</h2>
        <div className="row">
          <select value={kind} onChange={(e) => setKind(e.target.value)} aria-label="상담 종류">
            <option value="all">전체 종류</option>
            <option value="online">글 상담</option>
            <option value="meet">대면 상담</option>
          </select>
          <div className="tabs" role="tablist">
            {[['todo', `확인할 것 ${groups.todo.length}`], ['open', `진행 중 ${groups.open.length}`], ['done', `마침 ${groups.done.length}`], ['all', '전체']].map(([k, label]) => (
              <button key={k} role="tab" aria-selected={filter === k} className={`tab ${filter === k ? 'on' : ''}`} onClick={() => setFilter(k)}>{label}</button>
            ))}
          </div>
        </div>
      </div>
      <p className="muted small">'확인할 것'은 확인 전 대면 신청과, 학생이 새로 글을 쓴 글 상담이에요. 줄을 누르면 자세히 보고 답할 수 있어요.</p>
      {!loading && <Board items={shown} viewer="teacher" onOpen={setOpenId} empty={filter === 'todo' ? '확인할 상담이 없어요.' : '상담이 없어요.'} />}
    </section>
  );
}

export default function CounselPage() {
  const { isTeacher } = useAuth();
  return <ClassGate>{isTeacher ? <TeacherCounsel /> : <StudentCounsel />}</ClassGate>;
}
