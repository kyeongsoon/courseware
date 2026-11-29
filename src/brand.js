import { useEffect, useState } from 'react';
import { doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from './firebase';
import { useAuth } from './contexts/AuthContext';
import { useCurrentClass } from './contexts/ClassContext';

/**
 * 사이트 이름·로고 (선생님마다)
 * brands/{교사 uid} { name, emoji, theme, updatedAt } — 선생님이 바꾸고, 그 선생님 반 학생에게도 보임
 * 정하지 않았으면 기본 'Hello, Class!' 👋
 */
export const DEFAULT_BRAND = { name: 'Hello, Class!', emoji: '👋', theme: 'green' };

// 색 테마: 전체 배경 + 버튼·강조색 (흰 글씨가 잘 보이는 진한 색으로)
export const THEMES = {
  green: { label: '초록', bg: '#f4f4f5', accent: '#22b573', primary: '#138a52', hover: '#0f7646', soft: '#e3f6ec', text: '#0f7646' },
  mint: { label: '민트', bg: '#eef8f4', accent: '#14b8a6', primary: '#0f766e', hover: '#115e59', soft: '#ccfbf1', text: '#0f766e' },
  sky: { label: '하늘', bg: '#edf7fb', accent: '#06b6d4', primary: '#0e7490', hover: '#155e75', soft: '#cffafe', text: '#0e7490' },
  blue: { label: '파랑', bg: '#eff4fc', accent: '#3b82f6', primary: '#2563eb', hover: '#1d4ed8', soft: '#dbeafe', text: '#1d4ed8' },
  purple: { label: '보라', bg: '#f5f2fc', accent: '#8b5cf6', primary: '#7c3aed', hover: '#6d28d9', soft: '#ede9fe', text: '#6d28d9' },
  pink: { label: '분홍', bg: '#fdf2f6', accent: '#ec4899', primary: '#be185d', hover: '#9d174d', soft: '#fce7f3', text: '#be185d' },
  orange: { label: '주황', bg: '#fdf5ec', accent: '#f97316', primary: '#c2410c', hover: '#9a3412', soft: '#ffedd5', text: '#c2410c' },
  yellow: { label: '노랑', bg: '#fdf9e9', accent: '#eab308', primary: '#a16207', hover: '#854d0e', soft: '#fef9c3', text: '#854d0e' },
  gray: { label: '회색', bg: '#f1f1f3', accent: '#71717a', primary: '#3f3f46', hover: '#27272a', soft: '#e4e4e7', text: '#27272a' },
};

// 화면 전체에 테마 색 입히기 (로그아웃하면 기본색으로)
export function applyTheme(key) {
  const t = THEMES[key] ?? THEMES.green;
  const r = document.documentElement.style;
  r.setProperty('--bg', t.bg);
  r.setProperty('--accent', t.accent);
  r.setProperty('--primary', t.primary);
  r.setProperty('--primary-hover', t.hover);
  r.setProperty('--primary-soft', t.soft);
  r.setProperty('--primary-text', t.text);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t.accent);
}
export const clearTheme = () => {
  ['--bg', '--accent', '--primary', '--primary-hover', '--primary-soft', '--primary-text'].forEach((v) => document.documentElement.style.removeProperty(v));
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEMES.green.accent);
};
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
      setBrand({
        name: d?.name || DEFAULT_BRAND.name, emoji: d?.emoji || DEFAULT_BRAND.emoji, theme: THEMES[d?.theme] ? d.theme : DEFAULT_BRAND.theme,
      });
    }, () => setBrand(DEFAULT_BRAND));
  }, [owner]);
  return brand;
}

export const saveBrand = (uid, { name, emoji, theme }) => setDoc(doc(db, 'brands', uid), {
  name: name.trim().slice(0, MAX_NAME), emoji: (emoji || DEFAULT_BRAND.emoji).trim().slice(0, 8),
  theme: THEMES[theme] ? theme : DEFAULT_BRAND.theme, updatedAt: serverTimestamp(),
});
