import { useEffect, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  getDocs,
  arrayRemove,
  writeBatch,
} from 'firebase/firestore';
import { auth, db } from './firebase';
import { useAuth } from './contexts/AuthContext';

/**
 * classes/{classId}
 * { name: '2학년 3반', teacherUid, createdAt }
 * 학생의 소속 반은 users/{uid}.classId 에 저장 (학생 한 명은 한 반에만 속함)
 */

// 반 목록 실시간 구독 (이름순)
// - 교사: 내가 만든 반만 (교사마다 자기 반만 봄)
// - 학생: 내 반 하나
export function useClasses(enabled = true) {
  const { user, profile, isTeacher } = useAuth();
  const [classes, setClasses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const uid = user?.uid;
  const myClass = profile?.classId ?? null;

  useEffect(() => {
    if (!enabled || !uid || !profile) {
      setClasses([]);
      setLoading(!profile && !!uid);
      return undefined;
    }
    const fail = (err) => {
      setError(err.code ?? err.message);
      setLoading(false);
    };
    if (isTeacher) {
      return onSnapshot(query(collection(db, 'classes'), where('teacherUid', '==', uid)), (snap) => {
        setClasses(snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((x, y) => x.name.localeCompare(y.name, 'ko', { numeric: true })));
        setLoading(false);
      }, fail);
    }
    if (!myClass) {
      setClasses([]);
      setLoading(false);
      return undefined;
    }
    return onSnapshot(doc(db, 'classes', myClass), (snap) => {
      setClasses(snap.exists() ? [{ id: snap.id, ...snap.data() }] : []);
      setLoading(false);
    }, fail);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, uid, isTeacher, myClass, !!profile]);

  return { classes, loading, error };
}

export function normalizeClassName(name) {
  return name.trim().replace(/\s+/g, ' ');
}

// 반 ID 는 '내 uid-임의 20자' (보안 규칙이 이 모양만 만들게 함: 지운 남의 반 ID 를 다시 쓰지 못하게)
export async function createClass(name, teacherUid) {
  const ref = doc(db, 'classes', `${teacherUid}-${doc(collection(db, 'classes')).id}`);
  await setDoc(ref, {
    name: normalizeClassName(name),
    teacherUid,
    createdAt: serverTimestamp(),
  });
  return ref.id;
}

export function renameClass(classId, name) {
  return updateDoc(doc(db, 'classes', classId), { name: normalizeClassName(name) });
}

// 여러 학생의 소속 반을 한 번에 변경 (classId 가 null 이면 반에서 빼기)
// Firestore 일괄 쓰기는 한 번에 500건까지라 나눠서 처리
export async function assignStudents(uids, classId) {
  for (let i = 0; i < uids.length; i += 450) {
    const batch = writeBatch(db);
    uids.slice(i, i + 450).forEach((uid) => batch.update(doc(db, 'users', uid), { classId: classId ?? null }));
    await batch.commit();
  }
}

// 반 삭제: 소속 학생들을 먼저 '반 없음'으로 돌린 뒤 반 문서 삭제 (학생 계정은 그대로)
// 이 반에 공개돼 있던 차시에서도 반을 빼서, 지운 반이 공개 목록에 남지 않게 함
export async function deleteClass(classId, memberUids) {
  await assignStudents(memberUids, null);
  // 내 차시 중 이 반에 공개된 것 (교사마다 자기 차시만 읽을 수 있어 teacherUid 로 찾음)
  const mine = await getDocs(query(collection(db, 'lessons'), where('teacherUid', '==', auth.currentUser.uid)));
  const opened = mine.docs.filter((d) => (d.data().openClassIds ?? []).includes(classId));
  for (let i = 0; i < opened.length; i += 450) {
    const batch = writeBatch(db);
    opened.slice(i, i + 450).forEach((d) => batch.update(d.ref, { openClassIds: arrayRemove(classId) }));
    await batch.commit();
  }
  await deleteDoc(doc(db, 'classes', classId));
}

// 학번 앞자리로 반 이름 추천: 30215 → '3학년 2반', 2103 → '2학년 1반'
export function suggestClassName(studentId = '') {
  const m = /^(\d)(\d{2})\d{2}$/.exec(studentId) || /^(\d)(\d)\d{2}$/.exec(studentId);
  return m ? `${Number(m[1])}학년 ${Number(m[2])}반` : '';
}
