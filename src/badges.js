import { useEffect, useState } from 'react';
import { useAuth } from './contexts/AuthContext';
import { useCurrentClass } from './contexts/ClassContext';
import { modeOf, needsTeacher, useCounsel, useMyChat } from './counsel';
import { useFeedback } from './feedback';

/**
 * 사이트 안 알림 숫자 (메뉴 빨간 배지, 브라우저 탭 제목, 설치한 앱 아이콘 숫자)
 * - 교사: 지금 고른 반의 '확인할 상담' (확인 전 대면 신청 + 학생이 새로 쓴 글)
 * - 학생: 상담 화면을 마지막으로 본 뒤 온 선생님 답글·대면 신청 답변
 * - 관리자: 새로 들어온 오류·건의
 *   (마지막으로 본 때는 이 기기에 기억 — 상담 화면을 열면 지워짐)
 */
const SEEN_KEY = (uid) => `hc-counsel-seen-${uid}`;
const seenAt = (uid) => {
  try {
    return Number(localStorage.getItem(SEEN_KEY(uid))) || 0;
  } catch {
    return 0;
  }
};
export function markCounselSeen(uid) {
  try {
    localStorage.setItem(SEEN_KEY(uid), String(Date.now()));
  } catch {
    /* 기억 못 해도 됨 */
  }
  window.dispatchEvent(new Event('hc-counsel-seen'));
}

const ms = (t) => t?.toMillis?.() ?? 0;

export function useBadges() {
  const { user, isTeacher, isAdmin, profile } = useAuth();
  const feedback = useFeedback({ admin: isAdmin, uid: isAdmin ? user?.uid : null }) ?? [];
  const { classId } = useCurrentClass();
  const uid = user?.uid;
  const { items } = useCounsel({ isTeacher, classId, uid });
  const chat = useMyChat(isTeacher ? null : profile?.classId, isTeacher ? null : uid);
  const [seen, setSeen] = useState(() => (uid ? seenAt(uid) : 0));
  useEffect(() => {
    if (!uid) return undefined;
    setSeen(seenAt(uid));
    const on = () => setSeen(seenAt(uid));
    window.addEventListener('hc-counsel-seen', on);
    window.addEventListener('storage', on);
    return () => {
      window.removeEventListener('hc-counsel-seen', on);
      window.removeEventListener('storage', on);
    };
  }, [uid]);

  let counsel = 0;
  if (isTeacher) counsel = items.filter(needsTeacher).length;
  else {
    if (chat && chat.lastBy === 'teacher' && ms(chat.lastAt) > seen) counsel += 1;
    counsel += items.filter((c) => modeOf(c) === 'meet' && c.reply && ms(c.updatedAt) > seen).length;
  }
  // 관리자: 아직 '접수' 상태인 오류·건의
  return { '/counsel': counsel, '/feedback': isAdmin ? feedback.filter((x) => x.status === 'new').length : 0 };
}

// 브라우저 탭 제목 "(2) Hello, Class!" + 설치한 앱 아이콘 숫자
export function useBadgeEffects(total) {
  useEffect(() => {
    const base = 'Hello, Class!';
    document.title = total > 0 ? `(${total}) ${base}` : base;
    try {
      if (total > 0) navigator.setAppBadge?.(total)?.catch?.(() => {});
      else navigator.clearAppBadge?.()?.catch?.(() => {});
    } catch {
      /* 앱 아이콘 숫자를 못 쓰는 브라우저 */
    }
  }, [total]);
}
