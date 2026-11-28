import { useCallback, useEffect, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from './firebase';
import { useAuth } from './contexts/AuthContext';

// 교사 전용: 내가 만든(관리하는) 학생 목록 실시간 구독 — users.createdBy == 나 (보안 규칙도 같음)
// 반 배정 등을 바꾸면 화면이 자동으로 갱신됨
export function useStudents() {
  const { user } = useAuth();
  const uid = user?.uid;
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(
    () => uid &&
      onSnapshot(
        query(collection(db, 'users'), where('createdBy', '==', uid)),
        (snap) => {
          // 삭제된 학생(무료 요금제에서 정지만 된 계정)은 명단에서 뺌
          setStudents(snap.docs.map((d) => d.data()).filter((u) => u.role !== 'teacher' && !u.deleted)
            .sort((a, b) => String(a.studentId ?? '').localeCompare(String(b.studentId ?? ''))));
          setLoading(false);
        },
        (err) => {
          setError(err.code ?? err.message);
          setLoading(false);
        },
      ),
    [uid],
  );

  // 실시간 구독이라 다시 불러올 필요 없음 (기존 호출부 호환용)
  const reload = useCallback(() => {}, []);
  return { students, loading, error, reload };
}
