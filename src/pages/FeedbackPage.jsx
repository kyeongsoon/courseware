import { useState } from 'react';
import { ArrowLeft, Bug, ImagePlus, Lightbulb, MessageCircleWarning, Send, Trash2, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { formatDateTime } from '../util/dates';
import {
  KINDS, MAX_IMAGES, STATUS, answerFeedback, deleteFeedback, sendFeedback, shrinkImage, useFeedback, useImages,
} from '../feedback';

const kindIcon = { bug: Bug, idea: Lightbulb, etc: MessageCircleWarning };
const StatusTag = ({ s }) => <span className={`tag ${s === 'done' ? 'done' : s === 'doing' ? 'info-tag' : 'warn'}`}>{STATUS[s]}</span>;

// 그림 크게 보기
function Lightbox({ src, onClose }) {
  if (!src) return null;
  return (
    <div className="modal-back lightbox" onClick={onClose}>
      <img src={src} alt="첨부 그림 크게 보기" />
    </div>
  );
}

function Images({ item }) {
  const imgs = useImages(item.id, item.imageCount);
  const [big, setBig] = useState(null);
  if (!item.imageCount) return null;
  return (
    <>
      <div className="fb-thumbs">
        {imgs.map((src, i) => <button key={i} type="button" className="fb-thumb" onClick={() => setBig(src)}><img src={src} alt={`첨부 그림 ${i + 1}`} /></button>)}
        {imgs.length < item.imageCount && <span className="muted small">그림 불러오는 중…</span>}
      </div>
      <Lightbox src={big} onClose={() => setBig(null)} />
    </>
  );
}

// ── 쓰기 ──
function FeedbackForm() {
  const { profile } = useAuth();
  const [kind, setKind] = useState('bug');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [place, setPlace] = useState('');
  const [images, setImages] = useState([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const addFiles = async (files) => {
    setErr('');
    const list = [...files].filter((f) => f.type.startsWith('image/'));
    if (!list.length) return;
    const room = MAX_IMAGES - images.length;
    if (room <= 0) return setErr(`그림은 ${MAX_IMAGES}장까지 붙일 수 있어요.`);
    try {
      const done = [];
      for (const f of list.slice(0, room)) done.push(await shrinkImage(f));
      setImages((was) => [...was, ...done].slice(0, MAX_IMAGES));
      if (list.length > room) setErr(`그림은 ${MAX_IMAGES}장까지만 붙였어요.`);
    } catch (e) {
      setErr(e.message);
    }
  };
  const onPaste = (e) => {
    const files = [...(e.clipboardData?.items ?? [])].filter((i) => i.type.startsWith('image/')).map((i) => i.getAsFile()).filter(Boolean);
    if (files.length) {
      e.preventDefault();
      addFiles(files);
    }
  };
  const submit = async (e) => {
    e.preventDefault();
    if (!title.trim()) return setErr('제목을 적어 주세요.');
    if (!body.trim()) return setErr('내용을 적어 주세요.');
    setBusy(true);
    setErr('');
    try {
      await sendFeedback({ profile, kind, title, body, where: place, images });
      setTitle('');
      setBody('');
      setPlace('');
      setImages([]);
      setMsg('보냈어요. 고마워요! 답변은 아래 "내가 보낸 글"에서 볼 수 있어요.');
    } catch (e2) {
      setErr(`보내지 못했어요: ${e2.code ?? e2.message}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="panel fb-form" onSubmit={submit} onPaste={onPaste}>
      <h2><MessageCircleWarning size={18} className="h-icon" /> 오류 신고·건의하기</h2>
      <p className="muted small">사이트가 이상하게 동작하거나, 있었으면 하는 기능이 있으면 알려 주세요. 화면을 캡처해서 붙이면 더 빨리 고칠 수 있어요. (쓰는 기기 정보는 자동으로 함께 보내져요)</p>
      <div className="seg" role="radiogroup" aria-label="종류">
        {Object.entries(KINDS).map(([k, v]) => {
          const Icon = kindIcon[k];
          return <button key={k} type="button" role="radio" aria-checked={kind === k} className={`seg-btn ${kind === k ? 'on' : ''}`} onClick={() => setKind(k)}><Icon size={15} /> {v}</button>;
        })}
      </div>
      <label>제목<input value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} placeholder={kind === 'bug' ? '예: 출석 QR을 찍어도 출석이 안 돼요' : '예: 급식 메뉴도 보였으면 좋겠어요'} aria-label="제목" /></label>
      <label>내용<textarea rows={5} maxLength={3000} value={body} onChange={(e) => setBody(e.target.value)}
        placeholder={kind === 'bug' ? '무엇을 하다가, 어떤 일이 생겼는지 적어 주세요.' : '어떤 기능이 있으면 좋을지 편하게 적어 주세요.'} aria-label="내용" /></label>
      {kind === 'bug' && <label>어느 화면에서? <span className="muted small">(선택)</span><input value={place} maxLength={100} onChange={(e) => setPlace(e.target.value)} placeholder="예: 출석 체크, 자리표" aria-label="어느 화면" /></label>}
      <div className="fb-attach">
        <label className="btn small fb-file">
          <ImagePlus size={16} /> 그림 붙이기 ({images.length}/{MAX_IMAGES})
          <input type="file" accept="image/*" multiple onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} aria-label="그림 붙이기" />
        </label>
        <span className="muted small">캡처한 화면을 여기서 붙여넣기(Ctrl+V)해도 돼요.</span>
      </div>
      {images.length > 0 && (
        <div className="fb-thumbs">
          {images.map((src, i) => (
            <div key={i} className="fb-thumb">
              <img src={src} alt={`붙인 그림 ${i + 1}`} />
              <button type="button" className="fb-remove" title="빼기" onClick={() => setImages(images.filter((_, j) => j !== i))}><X size={14} /></button>
            </div>
          ))}
        </div>
      )}
      {err && <p className="error">{err}</p>}
      {msg && <p className="info">{msg}</p>}
      <div><button className="btn primary" disabled={busy}><Send size={16} /> {busy ? '보내는 중…' : '보내기'}</button></div>
    </form>
  );
}

// ── 글 하나 ──
function Detail({ item, admin, onBack }) {
  const [status, setStatus] = useState(item.status);
  const [reply, setReply] = useState(item.reply ?? '');
  const [saved, setSaved] = useState(false);
  const Icon = kindIcon[item.kind] ?? MessageCircleWarning;
  return (
    <section className="panel fb-detail">
      <div className="panel-head">
        <button className="btn small" onClick={onBack}><ArrowLeft size={15} /> 목록</button>
        {(admin || item.status === 'new') && (
          <button className="btn small danger" onClick={async () => { if (confirm('이 글을 지울까요?')) { await deleteFeedback(item.id); onBack(); } }}><Trash2 size={14} /> 삭제</button>
        )}
      </div>
      <h2 className="counsel-title"><span className="tag muted-tag"><Icon size={13} /> {KINDS[item.kind]}</span> {item.title} <StatusTag s={item.status} /></h2>
      <p className="muted small">
        {admin && <b>{item.name} ({item.role === 'teacher' ? '선생님' : '학생'}) · </b>}{formatDateTime(item.createdAt)}
        {item.where && ` · 화면: ${item.where}`}{admin && ` · ${item.device}`}
      </p>
      <p className="pre counsel-body">{item.body}</p>
      <Images item={item} />
      {admin ? (
        <div className="stack-sm">
          <textarea rows={3} maxLength={2000} value={reply} onChange={(e) => { setReply(e.target.value); setSaved(false); }} placeholder="쓴 사람에게 보일 답변 (예: 고쳤어요! 새로고침해 보세요)" aria-label="답변" />
          <div className="row">
            <select value={status} onChange={(e) => { setStatus(e.target.value); setSaved(false); }} aria-label="상태">
              {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <button className="btn small primary" onClick={async () => { await answerFeedback(item.id, { status, reply }); setSaved(true); }}>저장</button>
            {saved && <span className="info small">저장했어요</span>}
          </div>
        </div>
      ) : item.reply ? (
        <div className="reply"><span className="label-like">답변</span><p className="pre">{item.reply}</p></div>
      ) : <p className="muted small">아직 답변이 없어요.</p>}
    </section>
  );
}

function List({ items, admin, onOpen }) {
  if (!items.length) return <p className="muted">{admin ? '들어온 글이 없어요.' : '아직 보낸 글이 없어요.'}</p>;
  return (
    <ul className="counsel-board">
      {items.map((x) => {
        const Icon = kindIcon[x.kind] ?? MessageCircleWarning;
        return (
          <li key={x.id}>
            <button type="button" className={`board-row ${admin && x.status === 'new' ? 'attention' : ''}`} onClick={() => onOpen(x.id)}>
              <span className="tag muted-tag"><Icon size={13} /> {KINDS[x.kind]}</span>
              <span className="board-main">
                <span className="board-title">{x.title}{x.imageCount > 0 && <span className="muted small"> · 그림 {x.imageCount}</span>}</span>
                <span className="muted small">{admin ? `${x.name} (${x.role === 'teacher' ? '선생님' : '학생'}) · ` : ''}{formatDateTime(x.createdAt)}{!admin && x.reply ? ' · 답변 있음' : ''}</span>
              </span>
              <StatusTag s={x.status} />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export default function FeedbackPage() {
  const { user, isAdmin } = useAuth();
  const items = useFeedback({ admin: isAdmin, uid: user?.uid });
  const [openId, setOpenId] = useState(null);
  const [filter, setFilter] = useState('open');
  const opened = items?.find((x) => x.id === openId);
  if (opened) return <Detail key={opened.id} item={opened} admin={isAdmin} onBack={() => setOpenId(null)} />;
  if (items === undefined) return <div className="muted">불러오는 중…</div>;
  if (isAdmin) {
    const groups = { open: items.filter((x) => x.status !== 'done'), done: items.filter((x) => x.status === 'done'), all: items };
    return (
      <>
        <section className="panel">
          <div className="panel-head">
            <h2><MessageCircleWarning size={18} className="h-icon" /> 들어온 오류·건의 <span className="muted small">(관리자)</span></h2>
            <div className="tabs" role="tablist">
              {[['open', `처리 전 ${groups.open.length}`], ['done', `처리 완료 ${groups.done.length}`], ['all', '전체']].map(([k, v]) => (
                <button key={k} role="tab" aria-selected={filter === k} className={`tab ${filter === k ? 'on' : ''}`} onClick={() => setFilter(k)}>{v}</button>
              ))}
            </div>
          </div>
          <p className="muted small">학생과 선생님 누구나 보낸 글이 모여요. 줄을 누르면 그림을 크게 보고 답변·상태를 남길 수 있어요.</p>
          <List items={groups[filter]} admin onOpen={setOpenId} />
        </section>
        <FeedbackForm />
      </>
    );
  }
  return (
    <>
      <FeedbackForm />
      <section className="panel">
        <h2>내가 보낸 글</h2>
        <List items={items} onOpen={setOpenId} />
      </section>
    </>
  );
}
