import { useEffect, useState } from 'react';
import {
  Timestamp, collection, deleteDoc, doc, onSnapshot, query, runTransaction, serverTimestamp, setDoc, where,
} from 'firebase/firestore';
import { auth, db } from './firebase';

/**
 * 교사 초대 코드 (1인 1코드)
 * inviteCodes/{코드}  { createdBy, memo, createdAt, expiresAt, usedBy, usedAt, usedEmail, usedName }
 * - 관리자 교사(users.admin == true)만 만들고 봄. 코드는 한 번 쓰면 끝, 쓰기 전엔 취소(삭제) 가능
 * - Google 로그인한 새 사용자가 코드를 넣으면 교사 계정이 만들어지고 코드는 '사용됨'으로 (한 번에 함께 저장)
 * - 코드 확인은 보안 규칙이 함 (코드 문서는 관리자만 읽을 수 있어 목록을 볼 수 없음)
 */
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 헷갈리는 0·O·1·I 뺌
export const VALID_DAYS = 14;

export function newCode() {
  const r = crypto.getRandomValues(new Uint32Array(10));
  const s = Array.from(r, (x) => ALPHABET[x % ALPHABET.length]).join('');
  return `${s.slice(0, 5)}-${s.slice(5)}`;
}
export const normalizeCode = (v) => {
  const s = String(v ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  return s.length === 10 ? `${s.slice(0, 5)}-${s.slice(5)}` : s;
};
export const joinUrl = (code) => `${window.location.origin}/login?code=${code}`;

export function useInvites() {
  const [list, setList] = useState(undefined);
  useEffect(() => {
    const uid = auth.currentUser?.uid;
    if (!uid) return setList([]);
    return onSnapshot(query(collection(db, 'inviteCodes'), where('createdBy', '==', uid)),
      (s) => setList(s.docs.map((d) => ({ code: d.id, ...d.data({ serverTimestamps: 'estimate' }) }))
        .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0))),
      () => setList([]));
  }, []);
  return list;
}

export async function createInvite(memo) {
  const code = newCode();
  await setDoc(doc(db, 'inviteCodes', code), {
    createdBy: auth.currentUser.uid, memo: memo.trim().slice(0, 40), createdAt: serverTimestamp(),
    expiresAt: Timestamp.fromMillis(Date.now() + VALID_DAYS * 86400000),
    usedBy: null, usedAt: null, usedEmail: '', usedName: '',
  });
  return code;
}
export const cancelInvite = (code) => deleteDoc(doc(db, 'inviteCodes', code));

// 새 교사 가입: users 문서 만들기 + 코드 사용 표시를 한 번에 (둘 다 되거나 둘 다 안 됨)
// 트랜잭션으로 보내서 서버가 받아들인 뒤에만 화면이 바뀜 (일괄 쓰기는 먼저 '교사'로 보였다가 거절되면 되돌아가 깜빡임)
export async function joinAsTeacher(code, displayName) {
  const u = auth.currentUser;
  const name = displayName.trim().slice(0, 30);
  await runTransaction(db, async (tx) => {
    tx.set(doc(db, 'users', u.uid), {
      uid: u.uid, email: u.email ?? '', displayName: name, role: 'teacher', inviteCode: code,
      createdAt: serverTimestamp(), lastLoginAt: serverTimestamp(),
    });
    tx.update(doc(db, 'inviteCodes', code), { usedBy: u.uid, usedAt: serverTimestamp(), usedEmail: u.email ?? '', usedName: name });
  });
}
