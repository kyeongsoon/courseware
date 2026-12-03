import { useEffect, useState } from 'react';
import { collection, deleteDoc, doc, getDocs, onSnapshot, query, serverTimestamp, setDoc, where } from 'firebase/firestore';
import { db } from './firebase';
import { parts, ymd } from './scheduleCore';

/**
 * 학급 달력의 생일 (학생이 스스로 알리기로 한 것만)
 * birthdays/{classId_uid}  { classId, uid, name, studentId, month(1~12), day(1~31), updatedAt }
 *   태어난 해는 저장하지 않음. 학생은 자기 것만 쓰고 지움, 같은 반 학생과 담임이 봄, 담임은 지울 수 있음
 * 담임 달력에는 기초 조사 응답의 생년월일도 '나만 보기'로 함께 보여 줌 (응답은 원래 담임만 읽을 수 있음)
 */
export const DAYS_IN = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

// 기초 조사 생년월일 답('2011-05-03')에서 월·일만
export function monthDay(s) {
  const m = /^\d{4}-(\d{2})-(\d{2})$/.exec(String(s ?? '').trim());
  if (!m) return null;
  const month = +m[1];
  const day = +m[2];
  return month >= 1 && month <= 12 && day >= 1 && day <= DAYS_IN[month - 1] ? { month, day } : null;
}

const isLeap = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
// 그해 생일 날짜 숫자 (2월 29일생은 윤년이 아니면 2월 28일)
export const birthdayIn = (year, { month, day }) => ymd(year, month, month === 2 && day === 29 && !isLeap(year) ? 28 : day);
export const onDate = (list, d) => list.filter((b) => birthdayIn(parts(d)[0], b) === d);

export function useBirthdays(classId) {
  const [list, setList] = useState([]);
  useEffect(() => {
    if (!classId) return setList([]);
    return onSnapshot(query(collection(db, 'birthdays'), where('classId', '==', classId)),
      (s) => setList(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => setList([]));
  }, [classId]);
  return list;
}

export function useMyBirthday(classId, uid) {
  const [b, setB] = useState(undefined);
  useEffect(() => {
    if (!classId || !uid) return setB(null);
    return onSnapshot(doc(db, 'birthdays', `${classId}_${uid}`), (s) => setB(s.exists() ? s.data() : null), () => setB(null));
  }, [classId, uid]);
  return b;
}

export const shareBirthday = (classId, uid, profile, { month, day }) => setDoc(doc(db, 'birthdays', `${classId}_${uid}`), {
  classId, uid, name: profile.displayName ?? '', studentId: profile.studentId ?? '', month, day, updatedAt: serverTimestamp(),
});
export const unshareBirthday = (id) => deleteDoc(doc(db, 'birthdays', id));

// 학년 말 파기 때 함께 지우기
export async function deleteClassBirthdays(classId) {
  const snap = await getDocs(query(collection(db, 'birthdays'), where('classId', '==', classId)));
  await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)));
  return snap.size;
}
