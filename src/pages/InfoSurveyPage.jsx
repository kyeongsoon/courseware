import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowUp, ClipboardCheck, FileSpreadsheet, Lock, Plus, Send, Trash2, Unlock, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useCurrentClass } from '../contexts/ClassContext';
import ClassGate from '../components/ClassGate';
import { useStudents } from '../useStudents';
import { formatDateTime } from '../util/dates';
import {
  DEFAULT_INTRO, MAX_LEN, TEMPLATE, TYPES, answerText, deleteAllInfo, downloadExcel, missingRequired, newFieldId, questions,
  saveForm, setFormOpen, submitInfo, useInfoForm, useInfoResponses, useMyInfo,
} from '../infoSurvey';
import { deleteClassBirthdays } from '../birthdays';

// ── 문항 하나 (학생이 쓰는 칸) ──
function FieldInput({ q, value, onChange, readOnly }) {
  const id = `f-${q.id}`;
  const common = { id, disabled: readOnly, 'aria-label': q.label };
  let input;
  if (q.type === 'textarea') input = <textarea rows={3} maxLength={MAX_LEN} value={value ?? ''} onChange={(e) => onChange(e.target.value)} {...common} />;
  else if (q.type === 'date') input = <input type="date" value={value ?? ''} onChange={(e) => onChange(e.target.value)} {...common} />;
  else if (q.type === 'tel') input = <input type="tel" inputMode="tel" maxLength={20} placeholder="010-0000-0000" value={value ?? ''} onChange={(e) => onChange(e.target.value)} {...common} />;
  else if (q.type === 'choice' || q.type === 'multi') {
    const multi = q.type === 'multi';
    const cur = multi ? (value ?? []) : value;
    input = (
      <div className="chips" role="group" aria-label={q.label}>
        {q.options.map((o) => {
          const on = multi ? cur.includes(o) : cur === o;
          return (
            <button key={o} type="button" className={`chip-btn ${on ? 'on' : ''}`} disabled={readOnly} aria-pressed={on}
              onClick={() => onChange(multi ? (on ? cur.filter((x) => x !== o) : [...cur, o]) : on ? '' : o)}>{o}</button>
          );
        })}
      </div>
    );
  } else input = <input maxLength={MAX_LEN} value={value ?? ''} onChange={(e) => onChange(e.target.value)} {...common} />;
  return (
    <div className="info-field">
      <label htmlFor={id}>{q.label}{q.required && <span className="req"> *</span>}</label>
      {q.help && <span className="muted small">{q.help}</span>}
      {input}
    </div>
  );
}

function FormBody({ form, answers, set, readOnly }) {
  return form.fields.map((q) => (q.type === 'section'
    ? <h3 key={q.id} className="info-section">{q.label}</h3>
    : <FieldInput key={q.id} q={q} value={answers[q.id]} onChange={(v) => set(q.id, v)} readOnly={readOnly} />));
}

// ── 학생 ──
function StudentInfo() {
  const { user, profile } = useAuth();
  const { classId } = useCurrentClass();
  const form = useInfoForm(classId);
  const mine = useMyInfo(classId, user.uid);
  const [draft, setDraft] = useState(null);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  if (form === undefined || mine === undefined) return <div className="muted">불러오는 중…</div>;
  if (!form) return <section className="panel empty"><ClipboardCheck size={32} strokeWidth={1.5} /><p>아직 기초 조사가 없어요. 선생님이 열면 여기서 쓸 수 있어요.</p></section>;
  const answers = draft ?? mine?.answers ?? {};
  const set = (k, v) => { setDraft({ ...answers, [k]: v }); setMsg(''); };
  const onSubmit = async (e) => {
    e.preventDefault();
    const miss = missingRequired(form, answers);
    if (miss.length) return setErr(`꼭 써야 하는 문항이 비어 있어요: ${miss.join(', ')}`);
    setErr('');
    setBusy(true);
    try {
      await submitInfo(classId, user.uid, profile, answers);
      setDraft(null);
      setMsg('제출했어요. 조사가 열려 있는 동안은 다시 고칠 수 있어요.');
    } catch (e2) {
      setErr(e2.code === 'permission-denied' ? '제출할 수 없어요. 조사가 마감됐을 수 있어요.' : `실패: ${e2.code ?? e2.message}`);
    } finally {
      setBusy(false);
    }
  };
  const readOnly = !form.open;
  return (
    <form className="panel info-form" onSubmit={onSubmit}>
      <h2><ClipboardCheck size={18} className="h-icon" /> {form.title}</h2>
      {form.intro && <p className="info-intro">{form.intro}</p>}
      {mine && !draft && <p className="info">제출했어요 ({formatDateTime(mine.submittedAt)}).{form.open ? ' 마감 전까지 고칠 수 있어요.' : ''}</p>}
      {readOnly && <p className="muted"><Lock size={14} /> 마감된 조사예요. 내 응답만 볼 수 있어요.</p>}
      <FormBody form={form} answers={answers} set={set} readOnly={readOnly} />
      {err && <p className="error">{err}</p>}
      {msg && <p className="info">{msg}</p>}
      {!readOnly && <div><button className="btn primary" disabled={busy || (mine && !draft)}><Send size={16} /> {mine ? '고쳐서 제출' : '제출'}</button></div>}
    </form>
  );
}

// 학생 홈: 아직 안 낸 기초 조사 알림
export function InfoReminder() {
  const { user } = useAuth();
  const { classId } = useCurrentClass();
  const form = useInfoForm(classId);
  const mine = useMyInfo(form?.open ? classId : null, user?.uid);
  if (!form?.open || mine !== null) return null;
  return (
    <section className="panel notice">
      <span><ClipboardCheck size={18} className="h-icon" /> <b>{form.title}</b>을 아직 내지 않았어요.</span>
      <Link className="btn small primary" to="/info">쓰러 가기</Link>
    </section>
  );
}

// ── 교사: 문항 편집 ──
function FormEditor({ initial, onSave, onCancel, saving }) {
  const [form, setForm] = useState(initial);
  const setField = (i, patch) => setForm({ ...form, fields: form.fields.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
  const move = (i, d) => {
    const fs = [...form.fields];
    const j = i + d;
    if (j < 0 || j >= fs.length) return;
    [fs[i], fs[j]] = [fs[j], fs[i]];
    setForm({ ...form, fields: fs });
  };
  return (
    <div className="info-editor">
      <label>제목<input value={form.title} maxLength={60} onChange={(e) => setForm({ ...form, title: e.target.value })} aria-label="조사 제목" /></label>
      <label>안내 (수집 목적·보관 기간 — 학생에게 맨 위에 보여요)
        <textarea rows={3} value={form.intro} maxLength={1000} onChange={(e) => setForm({ ...form, intro: e.target.value })} aria-label="안내" />
      </label>
      <ul className="info-edit-list">
        {form.fields.map((x, i) => (
          <li key={x.id} className={x.type === 'section' ? 'sec' : ''}>
            <div className="row">
              <select value={x.type} onChange={(e) => setField(i, { type: e.target.value })} aria-label={`${i + 1}번 종류`}>
                {Object.entries(TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
              <input className="grow" value={x.label} maxLength={80} onChange={(e) => setField(i, { label: e.target.value })} aria-label={`${i + 1}번 문항`} />
              {x.type !== 'section' && <label className="check-line small"><input type="checkbox" checked={x.required} onChange={(e) => setField(i, { required: e.target.checked })} /> 필수</label>}
              <button type="button" className="icon-btn" title="위로" onClick={() => move(i, -1)}><ArrowUp size={15} /></button>
              <button type="button" className="icon-btn" title="아래로" onClick={() => move(i, 1)}><ArrowDown size={15} /></button>
              <button type="button" className="icon-btn" title="지우기" onClick={() => setForm({ ...form, fields: form.fields.filter((_, j) => j !== i) })}><X size={15} /></button>
            </div>
            {(x.type === 'choice' || x.type === 'multi') && (
              <input className="small" value={(x.options ?? []).join(', ')} onChange={(e) => setField(i, { options: e.target.value.split(',') })} placeholder="보기를 쉼표로 (예: 부, 모, 기타)" aria-label={`${i + 1}번 보기`} />
            )}
            {x.type !== 'section' && <input className="small muted-input" value={x.help ?? ''} maxLength={200} onChange={(e) => setField(i, { help: e.target.value })} placeholder="(선택) 도움말" aria-label={`${i + 1}번 도움말`} />}
          </li>
        ))}
      </ul>
      <div className="row">
        <button type="button" className="btn small" onClick={() => setForm({ ...form, fields: [...form.fields, { id: newFieldId(), type: 'text', label: '새 문항', help: '', required: false, options: [] }] })}><Plus size={14} /> 문항 추가</button>
        <span className="live-spacer" />
        {onCancel && <button type="button" className="btn small" onClick={onCancel}>취소</button>}
        <button type="button" className="btn primary" disabled={saving} onClick={() => onSave(form)}>{initial.open === undefined ? '저장하고 학생에게 열기' : '저장'}</button>
      </div>
    </div>
  );
}

// ── 교사 ──
function TeacherInfo() {
  const { user } = useAuth();
  const { classId, className } = useCurrentClass();
  const form = useInfoForm(classId);
  const responses = useInfoResponses(classId);
  const { students } = useStudents();
  const roster = useMemo(() => students.filter((s) => s.classId === classId), [students, classId]);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [sel, setSel] = useState(null);
  const [msg, setMsg] = useState('');
  if (form === undefined) return <div className="muted">불러오는 중…</div>;

  const save = async (f, open) => {
    setSaving(true);
    try {
      await saveForm(classId, { ...f, open: open ?? f.open }, user.uid);
      setEditing(false);
      setMsg('저장했어요.');
    } finally {
      setSaving(false);
    }
  };

  if (!form || editing) {
    return (
      <section className="panel">
        <h2><ClipboardCheck size={18} className="h-icon" /> {form ? '기초 조사 문항 고치기' : '학생 기초 조사 만들기'}</h2>
        {!form && <p className="muted small">기본 항목과 선택 항목이 들어간 틀이에요. 우리 반에 맞게 고친 뒤 학생에게 여세요. 부모 직업·학력, 경제 사정, 가족 사정처럼 지침상 받지 않는 항목은 넣지 않았어요.</p>}
        <FormEditor key={form ? 'edit' : 'new'} initial={form ?? { title: '학생 기초 조사', intro: DEFAULT_INTRO, fields: TEMPLATE }}
          saving={saving} onCancel={form ? () => setEditing(false) : null} onSave={(f) => save(f, form ? form.open : true)} />
      </section>
    );
  }

  const qs = questions(form);
  const byUid = Object.fromEntries(responses.map((r) => [r.uid, r]));
  const sorted = [...roster].sort((a, b) => String(a.studentId).localeCompare(String(b.studentId)));
  const done = sorted.filter((s) => byUid[s.uid]);
  const missing = sorted.filter((s) => !byUid[s.uid]);
  const show = ['birth', 'g1phone', 'career'].map((id) => qs.find((q) => q.id === id)).filter(Boolean);
  const selS = sel && roster.find((s) => s.uid === sel);

  return (
    <section className="panel">
      <div className="panel-head">
        <h2><ClipboardCheck size={18} className="h-icon" /> {form.title} {form.open ? <span className="tag done">진행 중</span> : <span className="tag muted-tag">마감</span>}</h2>
        <div className="row">
          <button className="btn small primary" onClick={() => downloadExcel({ form, roster, responses, className })}><FileSpreadsheet size={15} /> 엑셀 받기</button>
          <button className="btn small" onClick={() => setFormOpen(classId, !form.open)}>{form.open ? <><Lock size={14} /> 마감</> : <><Unlock size={14} /> 다시 열기</>}</button>
          <button className="btn small" onClick={() => setEditing(true)}>문항 고치기</button>
        </div>
      </div>
      {msg && <p className="info">{msg}</p>}
      <p className="small">제출 <b>{done.length}</b> / {roster.length}명
        {missing.length > 0 && <span className="muted"> · 아직 안 낸 학생: {missing.map((s) => s.displayName).join(', ')}</span>}</p>

      <div className="table-wrap">
        <table className="info-table">
          <thead><tr><th>학번</th><th>이름</th>{show.map((q) => <th key={q.id}>{q.label}</th>)}<th>제출</th></tr></thead>
          <tbody>
            {sorted.map((s) => {
              const r = byUid[s.uid];
              return (
                <tr key={s.uid} className={r ? 'clickable' : 'missing'} onClick={() => r && setSel(s.uid)}>
                  <td>{s.studentId}</td><td>{s.displayName}</td>
                  {show.map((q) => <td key={q.id}>{answerText(r?.answers?.[q.id])}</td>)}
                  <td>{r ? <span className="small">{formatDateTime(r.submittedAt)}</span> : <span className="tag warn">안 냄</span>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="muted small">학생 줄을 누르면 모든 응답을 볼 수 있어요. 전체 문항은 '엑셀 받기'로 받으세요.</p>

      {selS && byUid[sel] && (
        <div className="modal-back" onClick={() => setSel(null)}>
          <div className="modal info-detail" role="dialog" aria-label={`${selS.displayName} 기초 조사`} onClick={(e) => e.stopPropagation()}>
            <div className="panel-head"><h2>{selS.studentId} {selS.displayName}</h2><button className="icon-btn" onClick={() => setSel(null)} title="닫기"><X size={20} /></button></div>
            <dl className="info-dl">
              {form.fields.map((q) => (q.type === 'section'
                ? <h3 key={q.id} className="info-section">{q.label}</h3>
                : <div key={q.id}><dt>{q.label}</dt><dd>{answerText(byUid[sel].answers?.[q.id]) || <span className="muted">-</span>}</dd></div>))}
            </dl>
          </div>
        </div>
      )}

      <div className="danger-zone">
        <b>학년 말 파기</b>
        <p className="muted small">개인정보라 학년이 끝나면 지우는 게 원칙이에요. 엑셀로 필요한 것을 받아 둔 뒤 지우세요.</p>
        <button className="btn small danger" onClick={async () => {
          if (!confirm(`'${form.title}'과 학생 응답 ${responses.length}개, 학급 달력에 알린 생일까지 모두 지울까요? 되돌릴 수 없어요.`)) return;
          const n = await deleteAllInfo(classId);
          const b = await deleteClassBirthdays(classId);
          setMsg(`조사와 응답 ${n}개${b ? `, 생일 ${b}개` : ''}를 지웠어요.`);
        }}><Trash2 size={14} /> 조사·응답·생일 모두 지우기</button>
      </div>
    </section>
  );
}

export default function InfoSurveyPage() {
  const { isTeacher } = useAuth();
  return <ClassGate>{isTeacher ? <TeacherInfo /> : <StudentInfo />}</ClassGate>;
}
