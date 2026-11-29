import { useEffect, useState } from 'react';
import { addDoc, collection, deleteDoc, doc, getDocs, onSnapshot, query, serverTimestamp, setDoc, updateDoc, where } from 'firebase/firestore';
import { auth, db } from './firebase';
import { useAuth } from './contexts/AuthContext';
import { diffNeisEvents, fetchMeals } from './neisCore';

/**
 * 나이스 연동 — Firestore 쪽 (나이스 호출 자체는 neisCore.js)
 * schoolSettings/{교사 uid} { atptCode, schoolCode, schoolName, kind, region, apiKey, autoSync, updatedAt } — 그 교사만 읽고 씀
 * neisSync/{교사 uid} { at, ok, message, classes } — 매일 아침 자동 갱신 결과 (GitHub Actions 가 씀, 그 교사만 읽음)
 * classes/{classId}.school { atptCode, schoolCode, schoolName } — 학생이 급식을 볼 수 있게 학교 코드만 반 문서에 복사 (API 키는 안 넣음)
 */
export * from './neisCore';

// ── 학교 설정 ──
export function useSchoolSettings(enabled = true) {
  const { user } = useAuth();
  const uid = user?.uid;
  const [settings, setSettings] = useState(undefined);
  useEffect(() => {
    if (!enabled || !uid) return setSettings(null);
    return onSnapshot(doc(db, 'schoolSettings', uid), (s) => setSettings(s.exists() ? s.data() : null), () => setSettings(null));
  }, [enabled, uid]);
  return settings;
}

export const saveSchoolSettings = async (s) => {
  await setDoc(doc(db, 'schoolSettings', auth.currentUser.uid), { ...s, updatedAt: serverTimestamp() });
  // 반 문서 복사는 실패해도 괜찮음 (홈 화면을 열 때 다시 채움)
  try {
    const snap = await getDocs(query(collection(db, 'classes'), where('teacherUid', '==', auth.currentUser.uid)));
    await Promise.all(snap.docs.map((d) => copySchoolToClass(d.id, s)));
  } catch { /* 무시 */ }
};

// 반 문서에 넣는 학교 정보 (공개해도 되는 학교 코드만)
const publicSchool = (s) => ({ atptCode: s.atptCode, schoolCode: s.schoolCode, schoolName: s.schoolName ?? '' });
const sameSchool = (a, b) => !!a && !!b && a.atptCode === b.atptCode && a.schoolCode === b.schoolCode && (a.schoolName ?? '') === (b.schoolName ?? '');
const copySchoolToClass = (classId, s) => updateDoc(doc(db, 'classes', classId), { school: publicSchool(s) });

// 교사: 학교 설정을 해 둔 뒤에 만든 반이나 예전 반에도 학교 정보를 채워 둠 (학생 급식용)
export function useCopySchoolToClasses(settings, classes) {
  const need = settings?.schoolCode ? classes.filter((c) => !sameSchool(c.school, settings)).map((c) => c.id) : [];
  const key = need.join(',');
  useEffect(() => {
    if (!key) return;
    key.split(',').forEach((id) => copySchoolToClass(id, settings).catch(() => {}));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}

// 그 날의 급식 (같은 날 다시 볼 때는 이 기기에 기억해 둔 것)
export function useMeals(school, date) {
  const [state, setState] = useState({ loading: true, meals: [], error: '' });
  const atpt = school?.atptCode, code = school?.schoolCode, apiKey = school?.apiKey;
  useEffect(() => {
    if (!atpt || !code || !date) return setState({ loading: false, meals: [], error: '' });
    const cacheKey = `cw-meal:${atpt}:${code}:${date}`;
    try {
      const hit = sessionStorage.getItem(cacheKey);
      if (hit) return setState({ loading: false, meals: JSON.parse(hit), error: '' });
    } catch { /* 기억 못 해도 괜찮음 */ }
    let alive = true;
    setState({ loading: true, meals: [], error: '' });
    fetchMeals({ atptCode: atpt, schoolCode: code, apiKey }, date)
      .then((meals) => {
        try { sessionStorage.setItem(cacheKey, JSON.stringify(meals)); } catch { /* 무시 */ }
        if (alive) setState({ loading: false, meals, error: '' });
      })
      .catch((e) => alive && setState({ loading: false, meals: [], error: e.message }));
    return () => { alive = false; };
  }, [atpt, code, apiKey, date]);
  return state;
}

export function useNeisSyncStatus(enabled = true) {
  const { user } = useAuth();
  const uid = user?.uid;
  const [status, setStatus] = useState(null);
  useEffect(() => {
    if (!enabled || !uid) return undefined;
    return onSnapshot(doc(db, 'neisSync', uid), (s) => setStatus(s.exists() ? s.data() : null), () => setStatus(null));
  }, [enabled, uid]);
  return status;
}

// 그 기간에 예전에 나이스에서 가져온 일정과 비교해 바뀐 것만 지우고 더함. 직접 만든 일정은 그대로
export async function importSchedule(classId, events, { from, to }, teacherUid) {
  const snap = await getDocs(query(collection(db, 'events'), where('classId', '==', classId)));
  const old = snap.docs
    .filter((d) => d.data().source === 'neis' && d.data().date >= from && d.data().date <= to)
    .map((d) => ({ ...d.data(), ref: d.ref }));
  const { toDelete, toAdd } = diffNeisEvents(old, events);
  await Promise.all(toDelete.map((e) => deleteDoc(e.ref)));
  for (const e of toAdd) {
    await addDoc(collection(db, 'events'), {
      classId, title: e.title, type: e.type, date: e.date, endDate: e.endDate, note: '',
      source: 'neis', teacherUid, createdAt: serverTimestamp(),
    });
  }
  return { removed: toDelete.length, added: toAdd.length, kept: old.length - toDelete.length };
}
