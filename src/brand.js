import { useEffect, useState } from 'react';
import { doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from './firebase';
import { useAuth } from './contexts/AuthContext';
import { useCurrentClass } from './contexts/ClassContext';

/**
 * 사이트 이름·로고 (선생님마다)
 * brands/{교사 uid} { name, emoji, updatedAt } — 선생님이 바꾸고, 그 선생님 반 학생에게도 보임
 * 정하지 않았으면 기본 'Hello, Class!' 👋
 */
export const DEFAULT_BRAND = { name: 'Hello, Class!', emoji: '👋' };
export const EMOJIS = ['👋', '🏫', '🌱', '🍀', '⭐', '🌈', '☀️', '🐣', '📚', '🎈', '🦊', '🐻', '🌻', '🚀', '💡', '🎵'];
export const MAX_NAME = 20;

// 선생님: 나 / 학생: 내 반을 만든 선생님
export function useOwnerUid() {
  const { user, isTeacher } = useAuth();
  const { classes, classId } = useCurrentClass();
  return isTeacher ? user?.uid : classes.find((c) => c.id === classId)?.teacherUid;
}

export function useBrand() {
  const owner = useOwnerUid();
  const [brand, setBrand] = useState(DEFAULT_BRAND);
  useEffect(() => {
    if (!owner) return setBrand(DEFAULT_BRAND);
    return onSnapshot(doc(db, 'brands', owner), (s) => {
      const d = s.data();
      setBrand(d?.name ? { name: d.name, emoji: d.emoji || DEFAULT_BRAND.emoji } : DEFAULT_BRAND);
    }, () => setBrand(DEFAULT_BRAND));
  }, [owner]);
  return brand;
}

export const saveBrand = (uid, { name, emoji }) => setDoc(doc(db, 'brands', uid), {
  name: name.trim().slice(0, MAX_NAME), emoji: (emoji || DEFAULT_BRAND.emoji).trim().slice(0, 8), updatedAt: serverTimestamp(),
});
