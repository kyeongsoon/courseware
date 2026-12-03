import { collection, deleteDoc, deleteField, doc, getDoc, getDocs, query, serverTimestamp, updateDoc, where } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { auth, db, functions } from './firebase';

/**
 * 교사가 학생 계정 삭제
 * 1) 학생 기록 지우기: 기초 조사 응답, 생일, 출결, 알림 읽음, 설문 응답, 상담, 자리표의 자리, 교우관계 응답·관찰 기록
 * 2-a) 서버 기능(Cloud Functions, Blaze 요금제)을 켰으면: 로그인 계정과 users 문서까지 완전히 삭제
 * 2-b) 무료 요금제: users 문서를 '삭제됨'으로 바꾸고 반·이름을 지움 → 로그인해도 아무것도 못 함.
 *      로그인 계정은 남으므로 같은 학번을 다시 쓰려면 Firebase 콘솔 Authentication 에서 지워야 함
 */
export const FULL_DELETE = import.meta.env.VITE_ENABLE_PASSWORD_RESET === 'true';

// Firebase 콘솔의 로그인 계정(Authentication) 목록 바로가기 — 무료 요금제에서 로그인 계정을 지울 때
export const AUTH_CONSOLE_URL = `https://console.firebase.google.com/project/${import.meta.env.VITE_FIREBASE_PROJECT_ID}/authentication/users?hl=ko`;

async function deleteAll(q) {
  const snap = await getDocs(q);
  await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)));
  return snap.size;
}

// 여러 학생을 한 번에 지울 때 반복 조회를 줄이려고 내 반들의 공지·설문·자리표 등은 한 번만 읽음
// (교사마다 자기 반 자료만 읽을 수 있어, 모든 조회를 내 반(classId)으로 좁힘)
async function loadShared() {
  const classIds = (await getDocs(query(collection(db, 'classes'), where('teacherUid', '==', auth.currentUser.uid)))).docs.map((d) => d.id);
  const shared = { classIds, notices: [], polls: [], seating: [], surveys: [], responses: [], duties: [], notes: [] };
  const per = async (name, key) => {
    for (const c of classIds) shared[key].push(...(await getDocs(query(collection(db, name), where('classId', '==', c)))).docs);
  };
  await Promise.all([per('notices', 'notices'), per('polls', 'polls'), per('relSurveys', 'surveys'), per('relResponses', 'responses'), per('dutyRounds', 'duties'), per('relNotes', 'notes')]);
  for (const c of classIds) {
    const seat = await getDoc(doc(db, 'seating', c));
    if (seat.exists()) shared.seating.push(seat);
  }
  return shared;
}

// 내 반들에서 그 학생 기록 지우기 (classId 와 학생으로 좁혀 조회)
async function deleteInMyClasses(shared, name, field, uid) {
  for (const c of shared.classIds) await deleteAll(query(collection(db, name), where('classId', '==', c), where(field, '==', uid)));
}

async function removeRecords(uid, shared) {
  await deleteInMyClasses(shared, 'attendance', 'uid', uid);
  // 기초 조사 응답 (개인정보)
  await Promise.all(shared.classIds.map((c) => deleteDoc(doc(db, 'infoResponses', `${c}_${uid}`)).catch(() => {})));
  // 달력에 알린 생일
  await Promise.all(shared.classIds.map((c) => deleteDoc(doc(db, 'birthdays', `${c}_${uid}`)).catch(() => {})));
  // 상담: 글 상담의 이어진 글까지
  for (const c of shared.classIds) {
    const snap = await getDocs(query(collection(db, 'counsel'), where('classId', '==', c), where('studentUid', '==', uid)));
    for (const d of snap.docs) {
      const msgs = await getDocs(collection(db, 'counsel', d.id, 'messages'));
      await Promise.all(msgs.docs.map((m) => deleteDoc(m.ref)));
      await deleteDoc(d.ref);
    }
  }
  // 교우관계: 그 학생의 응답과 관찰 기록, 조사 명단에서 이름 빼기
  await Promise.all(shared.responses.filter((r) => r.data().uid === uid).map((r) => deleteDoc(r.ref)));
  // 다른 학생 응답에서 그 학생을 고른 것·갈등으로 적은 것 빼기
  for (const r of shared.responses) {
    const d = (shared.resData ??= new Map()).get(r.id) ?? r.data();
    shared.resData.set(r.id, d);
    if (d.uid === uid || shared.removed?.has(d.uid)) continue; // 지운(지울) 학생의 응답은 건너뜀
    const answers = Object.fromEntries(Object.entries(d.answers ?? {}).map(([q, l]) => [q, l.filter((x) => x !== uid)]));
    const conflicts = (d.conflicts ?? []).filter((c) => c.uid !== uid);
    if (JSON.stringify(answers) !== JSON.stringify(d.answers ?? {}) || conflicts.length !== (d.conflicts ?? []).length) {
      await updateDoc(r.ref, { answers, ...(d.conflicts ? { conflicts } : {}) });
      d.answers = answers; // 같은 목록으로 다음 학생을 지울 때 최신 내용 기준으로
      if (d.conflicts) d.conflicts = conflicts;
    }
  }
  // 역할·청소: 체크 기록 지우고 배정표에서 빼기
  await deleteInMyClasses(shared, 'dutyChecks', 'uid', uid);
  for (const r of shared.duties) {
    const d = (shared.dutyData ??= new Map()).get(r.id) ?? r.data();
    shared.dutyData.set(r.id, d);
    if (Object.values(d.assign ?? {}).some((l) => l.includes(uid))) {
      d.assign = Object.fromEntries(Object.entries(d.assign).map(([k, l]) => [k, l.filter((x) => x !== uid)]));
      await updateDoc(r.ref, { assign: d.assign });
    }
  }
  await Promise.all(shared.notes.filter((n) => n.data().a === uid || n.data().b === uid).map((n) => deleteDoc(n.ref).catch(() => {})));
  for (const s of shared.surveys) {
    const d = (shared.surveyData ??= new Map()).get(s.id) ?? s.data();
    shared.surveyData.set(s.id, d);
    const roster = d.roster ?? [];
    if (roster.some((r) => r.uid === uid)) {
      d.roster = roster.filter((r) => r.uid !== uid); // 여러 명을 지울 때 앞에서 뺀 학생이 되살아나지 않게
      await updateDoc(s.ref, { roster: d.roster });
    }
  }
  // 없는 문서를 지워도 오류가 아니므로 공지·설문마다 그 학생 문서를 지움
  await Promise.all([
    ...shared.notices.map((n) => deleteDoc(doc(db, 'notices', n.id, 'reads', uid))),
    ...shared.polls.map((p) => deleteDoc(doc(db, 'polls', p.id, 'responses', uid))),
  ]);
  // 자리표에서 그 학생 자리를 빈자리로
  for (const s of shared.seating) {
    const data = (shared.seatData ??= new Map()).get(s.id) ?? s.data();
    shared.seatData.set(s.id, data);
    const i = (data.cells ?? []).findIndex((c) => c?.uid === uid);
    if (i >= 0) {
      const cells = [...data.cells];
      cells[i] = null;
      data.cells = cells;
      data.locked = (data.locked ?? []).filter((x) => x !== i);
      await updateDoc(s.ref, { cells, locked: data.locked });
    }
  }
}

export async function deleteStudents(students, onProgress = () => {}) {
  const shared = await loadShared();
  shared.removed = new Set(students.map((s) => s.uid));
  const results = [];
  for (const [k, s] of students.entries()) {
    onProgress(k, students.length);
    try {
      await removeRecords(s.uid, shared);
      if (FULL_DELETE) {
        await httpsCallable(functions, 'deleteStudent')({ uid: s.uid });
      } else {
        await updateDoc(doc(db, 'users', s.uid), {
          deleted: true, deletedAt: serverTimestamp(), classId: null,
          displayName: deleteField(), mustChangePassword: false,
        });
      }
      results.push({ ...s, ok: true });
    } catch (e) {
      results.push({ ...s, ok: false, error: e.code ?? e.message });
    }
  }
  onProgress(students.length, students.length);
  return results;
}
