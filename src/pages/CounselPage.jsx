import { useState } from 'react';
import { ArrowLeft, HeartHandshake, MessageSquareText, Send, Trash2, Users } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useCurrentClass } from '../contexts/ClassContext';
import ClassGate from '../components/ClassGate';
import {
  ONLINE_STATUS, STATUS, TOPICS, answerCounsel, cancelCounsel, modeOf, needsTeacher, postMessage, requestCounsel,
  setOnlineStatus, startOnline, useCounsel, useMessages,
} from '../counsel';
import { formatDateTime } from '../util/dates';

const MODE = { meet: '대면', online: '글 상담' };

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
    if (!text.trim()) return;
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
        <p className="muted small">마친 상담이에요.{viewer === 'student' ? ' 더 이야기하고 싶으면 새 글로 상담해 주세요.' : ''}</p>
      ) : (
        <form className="thread-form" onSubmit={send}>
          <textarea rows={3} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)}
            placeholder={viewer === 'teacher' ? '학생에게 답글 남기기' : '이어서 묻거나 더 하고 싶은 이야기'} aria-label={viewer === 'teacher' ? '답글' : '이어서 쓰기'} />
          <div className="row">
            <button className="btn primary small" disabled={busy || !text.trim()}><Send size={15} /> {viewer === 'teacher' ? '답글 남기기' : '보내기'}</button>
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
        {online ? item.title : '대면 상담 신청'} <StatusTag c={item} viewer={viewer} />
      </h2>
      <p className="muted small">
        {viewer === 'teacher' && <b>{item.studentId} {item.name} · </b>}주제: {item.topic} · {formatDateTime(item.createdAt)}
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
                <span className="board-title">{online ? c.title : `대면 상담 신청 · ${c.topic}`}</span>
                <span className="muted small">{viewer === 'teacher' ? `${c.studentId} ${c.name} · ` : ''}{online ? `${c.topic} · ` : ''}{formatDateTime(c.lastAt ?? c.updatedAt ?? c.createdAt)}</span>
              </span>
              <StatusTag c={c} viewer={viewer} />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

// ── 학생 ──
function StudentCounsel() {
  const { user, profile } = useAuth();
  const { classId } = useCurrentClass();
  const { items } = useCounsel({ isTeacher: false, uid: user.uid });
  const [mode, setMode] = useState('online');
  const [topic, setTopic] = useState(TOPICS[0]);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [preferredTime, setPreferredTime] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [openId, setOpenId] = useState(null);
  const opened = items.find((c) => c.id === openId);
  if (opened) return <Detail item={opened} viewer="student" onBack={() => setOpenId(null)} />;

  const submit = async (e) => {
    e.preventDefault();
    if (mode === 'online' && !title.trim()) return setErr('제목을 적어 주세요.');
    if (!message.trim()) return setErr('하고 싶은 이야기를 적어 주세요.');
    setBusy(true);
    setErr('');
    try {
      if (mode === 'online') await startOnline({ classId, uid: user.uid, profile, topic, title, message });
      else await requestCounsel({ classId, uid: user.uid, profile, topic, message, preferredTime });
      setMessage('');
      setTitle('');
      setPreferredTime('');
      setMsg(mode === 'online' ? '보냈어요. 선생님이 답글을 남기면 아래 "내 상담"에 표시돼요.' : '신청했어요. 선생님이 시간을 정해 알려 줄 거예요.');
    } catch (e2) {
      setErr(`보내지 못했어요: ${e2.code ?? e2.message}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <section className="panel">
        <h2><HeartHandshake size={18} className="h-icon" /> 상담하기</h2>
        <p className="muted small">여기 쓴 내용은 <b>선생님만</b> 볼 수 있어요. 친구들은 볼 수 없어요.</p>
        <div className="mode-pick" role="tablist" aria-label="상담 방법">
          <button type="button" role="tab" aria-selected={mode === 'online'} className={`mode-card ${mode === 'online' ? 'on' : ''}`} onClick={() => { setMode('online'); setMsg(''); }}>
            <MessageSquareText size={22} /><b>글로 상담하기</b><span className="muted small">글로 묻고 선생님 답글을 받아요</span>
          </button>
          <button type="button" role="tab" aria-selected={mode === 'meet'} className={`mode-card ${mode === 'meet' ? 'on' : ''}`} onClick={() => { setMode('meet'); setMsg(''); }}>
            <Users size={22} /><b>대면 상담 신청</b><span className="muted small">선생님과 직접 만나서 이야기해요</span>
          </button>
        </div>
        <form className="stack" onSubmit={submit}>
          <label>
            주제
            <select value={topic} onChange={(e) => setTopic(e.target.value)}>
              {TOPICS.map((t) => <option key={t}>{t}</option>)}
            </select>
          </label>
          {mode === 'online' && (
            <label>제목<input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={60} placeholder="예: 진로 선택이 고민이에요" aria-label="제목" /></label>
          )}
          <label>
            {mode === 'online' ? '상담 내용' : '하고 싶은 이야기'}
            <textarea rows={6} value={message} onChange={(e) => setMessage(e.target.value)} maxLength={2000} placeholder="편하게 적어 주세요." aria-label="상담 내용" />
          </label>
          {mode === 'meet' && (
            <label>
              편한 시간 <span className="muted small">(선택)</span>
              <input value={preferredTime} onChange={(e) => setPreferredTime(e.target.value)} maxLength={100} placeholder="예: 수요일 점심시간" />
            </label>
          )}
          {err && <p className="error">{err}</p>}
          {msg && <p className="info">{msg}</p>}
          <div><button className="btn primary" type="submit" disabled={busy}><Send size={18} /> {busy ? '보내는 중…' : mode === 'online' ? '보내기' : '신청하기'}</button></div>
        </form>
      </section>
      {items.length > 0 && (
        <section className="panel">
          <h2>내 상담</h2>
          <Board items={items} viewer="student" onOpen={setOpenId} empty="" />
        </section>
      )}
    </>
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
