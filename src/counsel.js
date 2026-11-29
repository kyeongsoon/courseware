import { useEffect, useState } from 'react';
import { addDoc, collection, deleteDoc, doc, getDocs, onSnapshot, orderBy, query, serverTimestamp, setDoc, updateDoc, where, writeBatch } from 'firebase/firestore';
import { db } from './firebase';
import { tsMillis } from './util/dates';

/**
 * counsel/{id}  { classId, studentUid, name, studentId, topic, message, preferredTime,
 *                 mode: 'meet'(대면 상담 신청, 예전 자료는 mode 없음) | 'online'(글 상담),
 *                 title(글 상담 제목), status, reply(대면 상담 답변), replied(선생님이 한 번이라도 답함),
 *                 lastBy: 'student'|'teacher', lastAt, lastText(마지막 글 앞부분), createdAt, updatedAt }
 *   학생 화면의 '선생님과 1:1 대화'는 반_학생 이름의 글 상담 문서 하나에 계속 이어서 씀
 *   대면: status 'new'(확인 전) → 'scheduled'(상담 예정) → 'done'(상담 완료)
 *   글:   status 'new'(답변 기다림) ↔ 'answered'(답변함), 'done'(마침)
 * counsel/{id}/messages/{mid}  { by: 'student'|'teacher', uid, text, at } — 글 상담의 이어지는 글·답글
 */
export const TOPICS = ['학교생활', '친구관계', '진로·진학', '학습', '가정', '기타'];
export const STATUS = { new: '확인 전', scheduled: '상담 예정', done: '상담 완료' };
export const ONLINE_STATUS = { new: '답변 기다림', answered: '답변함', done: '마침' };
export const modeOf = (c) => c.mode ?? 'meet';
// 선생님이 봐야 할 것: 확인 전 대면 신청, 학생이 새로 글을 쓴 글 상담
export const needsTeacher = (c) => c.status === 'new';

// 교사: 반 전체 / 학생: 내 신청만
export function useCounsel({ isTeacher, classId, uid }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const q = isTeacher
      ? classId && query(collection(db, 'counsel'), where('classId', '==', classId))
      : uid && query(collection(db, 'counsel'), where('studentUid', '==', uid));
    if (!q) {
      setItems([]);
      setLoading(false);
      return undefined;
    }
    setLoading(true);
    return onSnapshot(q, (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      list.sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt));
      setItems(list);
      setLoading(false);
    }, () => setLoading(false));
  }, [isTeacher, classId, uid]);
  return { items, loading };
}

export function requestCounsel({ classId, uid, profile, topic, message, preferredTime }) {
  return addDoc(collection(db, 'counsel'), {
    classId,
    studentUid: uid,
    name: profile.displayName ?? '',
    studentId: profile.studentId ?? '',
    mode: 'meet',
    topic,
    message: message.trim(),
    preferredTime: preferredTime.trim(),
    status: 'new',
    reply: '',
    createdAt: serverTimestamp(),
  });
}

// 글 상담 시작: 제목 + 첫 글
export function startOnline({ classId, uid, profile, topic, title, message }) {
  return addDoc(collection(db, 'counsel'), {
    classId, studentUid: uid, name: profile.displayName ?? '', studentId: profile.studentId ?? '',
    mode: 'online', topic, title: title.trim().slice(0, 60), message: message.trim(), preferredTime: '',
    status: 'new', reply: '', lastBy: 'student', lastAt: serverTimestamp(), createdAt: serverTimestamp(),
  });
}

export function useMessages(counselId) {
  const [list, setList] = useState([]);
  useEffect(() => {
    if (!counselId) return setList([]);
    return onSnapshot(query(collection(db, 'counsel', counselId, 'messages'), orderBy('at')),
      (s) => setList(s.docs.map((d) => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) }))), () => setList([]));
  }, [counselId]);
  return list;
}

// 글 상담에 글 남기기 (학생: 이어서 묻기 / 교사: 답글). 글과 상담 상태를 한 번에 바꿈
// 학생이 쓰면 마친 상담도 다시 '답변 기다림'으로 열림
export async function postMessage(item, { by, uid, text }) {
  const body = text.trim().slice(0, 2000);
  const batch = writeBatch(db);
  batch.set(doc(collection(db, 'counsel', item.id, 'messages')), { by, uid, text: body, at: serverTimestamp() });
  batch.update(doc(db, 'counsel', item.id), by === 'teacher'
    ? { status: 'answered', replied: true, lastBy: 'teacher', lastAt: serverTimestamp(), lastText: body.slice(0, 80), updatedAt: serverTimestamp() }
    : { status: 'new', lastBy: 'student', lastAt: serverTimestamp(), lastText: body.slice(0, 80) });
  await batch.commit();
}

// ── 학생: 선생님과 1:1 대화 (반마다 하나) ──
export const chatId = (classId, uid) => `${classId}_${uid}`;

export function useMyChat(classId, uid) {
  const [chat, setChat] = useState(undefined);
  useEffect(() => {
    if (!classId || !uid) return setChat(null);
    return onSnapshot(doc(db, 'counsel', chatId(classId, uid)), (s) => setChat(s.exists() ? { id: s.id, ...s.data({ serverTimestamps: 'estimate' }) } : null), () => setChat(null));
  }, [classId, uid]);
  return chat;
}

// 처음이면 대화를 만들면서 첫 글로, 아니면 이어서
export async function sendChat({ chat, classId, uid, profile, text }) {
  if (chat) return postMessage(chat, { by: 'student', uid, text });
  const body = text.trim().slice(0, 2000);
  await setDoc(doc(db, 'counsel', chatId(classId, uid)), {
    classId, studentUid: uid, name: profile.displayName ?? '', studentId: profile.studentId ?? '',
    mode: 'online', topic: '기타', title: '선생님과 1:1 대화', message: body, preferredTime: '',
    status: 'new', reply: '', lastBy: 'student', lastAt: serverTimestamp(), lastText: body.slice(0, 80), createdAt: serverTimestamp(),
  });
}

export const setOnlineStatus = (id, status) => updateDoc(doc(db, 'counsel', id), { status, updatedAt: serverTimestamp() });

export const answerCounsel = (id, { status, reply }) =>
  updateDoc(doc(db, 'counsel', id), { status, reply: reply.trim(), updatedAt: serverTimestamp() });

// 상담 지우기: 글 상담의 이어진 글까지
export async function cancelCounsel(id) {
  const msgs = await getDocs(collection(db, 'counsel', id, 'messages'));
  await Promise.all(msgs.docs.map((d) => deleteDoc(d.ref)));
  await deleteDoc(doc(db, 'counsel', id));
}
