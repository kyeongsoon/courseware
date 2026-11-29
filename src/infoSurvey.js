import { useEffect, useState } from 'react';
import { collection, deleteDoc, doc, getDocs, onSnapshot, query, serverTimestamp, setDoc, updateDoc, where } from 'firebase/firestore';
import { db } from './firebase';

/**
 * 학기 초 학생 기초 조사 (반마다 하나)
 * infoForms/{classId}  { classId, title, intro, fields: [{ id, type, label, help, required, options }], open, teacherUid, updatedAt }
 *   type: 'section'(소제목) | 'text' | 'textarea' | 'tel' | 'date' | 'choice'(하나) | 'multi'(여러 개)
 * infoResponses/{classId_uid}  { classId, uid, name, studentId, answers: { 문항id: 값 }, submittedAt }
 *   학생은 자기 것만 쓰고 읽음(조사가 열려 있을 때), 담임만 전체를 봄
 */
export const MAX_LEN = 500;
export const TYPES = {
  section: '소제목', text: '짧은 글', textarea: '긴 글', tel: '전화번호', date: '날짜', choice: '하나 고르기', multi: '여러 개 고르기',
};

const f = (id, type, label, extra = {}) => ({ id, type, label, help: '', required: false, options: [], ...extra });
export const DEFAULT_INTRO = [
  '수집 목적: 학급 운영, 비상 연락, 상담 참고',
  '보관 기간: 이번 학년도가 끝날 때까지 (학년 말에 모두 지워요)',
  '응답은 담임 선생님만 볼 수 있어요. (선택) 표시가 있는 문항은 쓰지 않아도 돼요.',
].join('\n');

// 기본 틀: 꼭 필요한 기본 항목 + 쓰고 싶은 사람만 쓰는 선택 항목
export const TEMPLATE = [
  f('s_student', 'section', '학생 정보'),
  f('birth', 'date', '생년월일', { required: true }),
  f('phone', 'tel', '학생 휴대폰 번호', { help: '휴대폰이 없으면 비워 두세요.' }),
  f('address', 'text', '주소 (도로명)', { help: '통학 안전과 비상 상황에만 써요.' }),
  f('s_guardian', 'section', '보호자 (비상 연락)'),
  f('g1rel', 'choice', '보호자 1 관계', { required: true, options: ['부', '모', '조부', '조모', '기타'] }),
  f('g1name', 'text', '보호자 1 이름', { required: true }),
  f('g1phone', 'tel', '보호자 1 연락처', { required: true }),
  f('g2rel', 'choice', '보호자 2 관계', { options: ['부', '모', '조부', '조모', '기타'] }),
  f('g2name', 'text', '보호자 2 이름'),
  f('g2phone', 'tel', '보호자 2 연락처'),
  f('emerg', 'choice', '급할 때 먼저 연락할 분', { options: ['보호자 1', '보호자 2'] }),
  f('s_career', 'section', '진로'),
  f('career', 'text', '나의 진로 희망'),
  f('interest', 'text', '관심 있는 분야'),
  f('parentCareer', 'text', '(선택) 보호자가 바라는 진로'),
  f('s_school', 'section', '학교생활'),
  f('likeSubj', 'text', '좋아하는 과목'),
  f('hardSubj', 'text', '어려운 과목'),
  f('hobby', 'text', '특기·취미'),
  f('wantRole', 'text', '학급에서 해 보고 싶은 역할'),
  f('s_optional', 'section', '선택 항목 (쓰고 싶은 것만)'),
  f('health', 'textarea', '(선택) 알레르기·지병·복용하는 약', { help: '응급 상황과 급식에 대비하기 위해서예요. 쓰고 싶지 않으면 비워 두세요.' }),
  f('afterSchool', 'textarea', '(선택) 방과 후 일정 (학원 등)', { help: '상담 시간을 정할 때 참고해요.' }),
  f('commute', 'choice', '(선택) 통학 방법', { options: ['걸어서', '자전거', '버스', '지하철', '자가용', '기타'] }),
  f('commuteTime', 'choice', '(선택) 통학 시간', { options: ['10분 이내', '10~30분', '30분~1시간', '1시간 넘게'] }),
  f('sibling', 'text', '(선택) 같은 학교에 다니는 형제자매', { help: '학년과 반만 써 주세요. 예: 1학년 2반 동생' }),
  f('s_message', 'section', '하고 싶은 말'),
  f('message', 'textarea', '선생님께 하고 싶은 말, 담임 선생님이 알아 두면 좋을 점'),
];

export const newFieldId = () => `q${Math.random().toString(36).slice(2, 8)}`;
export const questions = (form) => (form?.fields ?? []).filter((x) => x.type !== 'section');

export function useInfoForm(classId) {
  const [form, setForm] = useState(undefined);
  useEffect(() => {
    if (!classId) return setForm(null);
    return onSnapshot(doc(db, 'infoForms', classId), (s) => setForm(s.exists() ? s.data() : null), () => setForm(null));
  }, [classId]);
  return form;
}

export const saveForm = (classId, form, teacherUid) => setDoc(doc(db, 'infoForms', classId), {
  classId, title: form.title.trim().slice(0, 60) || '학생 기초 조사', intro: (form.intro ?? '').slice(0, 1000),
  fields: form.fields.map((x) => ({
    id: x.id, type: x.type, label: x.label.trim().slice(0, 80), help: (x.help ?? '').trim().slice(0, 200), required: !!x.required,
    options: (x.type === 'choice' || x.type === 'multi') ? (x.options ?? []).map((o) => o.trim()).filter(Boolean).slice(0, 20) : [],
  })),
  open: !!form.open, teacherUid, updatedAt: serverTimestamp(),
});
export const setFormOpen = (classId, open) => updateDoc(doc(db, 'infoForms', classId), { open });

export function useInfoResponses(classId, enabled = true) {
  const [list, setList] = useState([]);
  useEffect(() => {
    if (!classId || !enabled) return setList([]);
    return onSnapshot(query(collection(db, 'infoResponses'), where('classId', '==', classId)),
      (s) => setList(s.docs.map((d) => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) }))), () => setList([]));
  }, [classId, enabled]);
  return list;
}

export function useMyInfo(classId, uid) {
  const [r, setR] = useState(undefined);
  useEffect(() => {
    if (!classId || !uid) return setR(null);
    return onSnapshot(doc(db, 'infoResponses', `${classId}_${uid}`), (s) => setR(s.exists() ? s.data({ serverTimestamps: 'estimate' }) : null), () => setR(null));
  }, [classId, uid]);
  return r;
}

export const submitInfo = (classId, uid, profile, answers) => setDoc(doc(db, 'infoResponses', `${classId}_${uid}`), {
  classId, uid, name: profile.displayName ?? '', studentId: profile.studentId ?? '',
  answers: Object.fromEntries(Object.entries(answers).map(([k, v]) => [k, Array.isArray(v) ? v.slice(0, 20).map((x) => String(x).slice(0, 80)) : String(v ?? '').slice(0, MAX_LEN)])),
  submittedAt: serverTimestamp(),
});

// 빈 필수 문항 이름들
export function missingRequired(form, answers) {
  return questions(form).filter((q) => q.required && (Array.isArray(answers[q.id]) ? !answers[q.id].length : !String(answers[q.id] ?? '').trim())).map((q) => q.label);
}

// 학년 말 파기: 조사와 응답 모두 지우기
export async function deleteAllInfo(classId) {
  const snap = await getDocs(query(collection(db, 'infoResponses'), where('classId', '==', classId)));
  await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)));
  await deleteDoc(doc(db, 'infoForms', classId));
  return snap.size;
}

export const answerText = (v) => (Array.isArray(v) ? v.join(', ') : v ?? '');

// 엑셀(.xlsx) 내려받기: 학번순, 한 줄에 한 명 (제출 안 한 학생도 빈 줄로)
export async function downloadExcel({ form, roster, responses, className }) {
  const { default: writeExcelFile } = await import('write-excel-file/universal');
  const qs = questions(form);
  const byUid = Object.fromEntries(responses.map((r) => [r.uid, r]));
  const head = ['학번', '이름', '제출', '제출 시각', ...qs.map((q) => q.label)].map((value) => ({ value, fontWeight: 'bold' }));
  const fmt = (ts) => {
    const d = ts?.toDate?.();
    return d ? new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'short', timeStyle: 'short' }).format(d) : '';
  };
  const rows = [...roster].sort((a, b) => String(a.studentId).localeCompare(String(b.studentId))).map((s) => {
    const r = byUid[s.uid];
    return [s.studentId ?? '', s.displayName ?? '', r ? 'O' : 'X', fmt(r?.submittedAt), ...qs.map((q) => answerText(r?.answers?.[q.id]) || null)].map((v) => (v === null ? null : String(v)));
  });
  const columns = [{ width: 8 }, { width: 10 }, { width: 5 }, { width: 16 }, ...qs.map((q) => ({ width: Math.min(40, Math.max(12, q.label.length + 4)) }))];
  const blob = await writeExcelFile([head, ...rows], { columns, stickyRowsCount: 1, stickyColumnsCount: 2, sheet: '기초조사' }).toBlob();
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(new Date());
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `기초조사_${className || '반'}_${today}.xlsx`.replace(/\s+/g, '');
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
