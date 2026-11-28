import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { joinAsTeacher, normalizeCode } from '../invites';

export const CODE_KEY = 'hc-invite-code';
const savedCode = () => {
  try {
    return sessionStorage.getItem(CODE_KEY) ?? '';
  } catch {
    return '';
  }
};

// Google 로그인했지만 계정이 없는 사람: 초대 코드가 있으면 교사로 가입
function TeacherJoin() {
  const { user, logout } = useAuth();
  const [name, setName] = useState(user?.displayName ?? '');
  const [code, setCode] = useState(savedCode());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const onSubmit = async (e) => {
    e.preventDefault();
    const c = normalizeCode(code);
    if (!/^[A-Z0-9]{5}-[A-Z0-9]{5}$/.test(c)) return setError('초대 코드 10자리를 확인해 주세요. (예: ABCDE-23456)');
    if (!name.trim()) return setError('이름을 입력해 주세요.');
    setBusy(true);
    setError('');
    try {
      await joinAsTeacher(c, name);
      try { sessionStorage.removeItem(CODE_KEY); } catch { /* 없어도 됨 */ }
    } catch (err) {
      setError(err.code === 'permission-denied' || err.code === 'not-found'
        ? '쓸 수 없는 초대 코드예요. 이미 쓰였거나, 기한이 지났거나, 잘못 입력했을 수 있어요. 초대한 선생님께 새 코드를 받아 주세요.'
        : `가입 실패: ${err.code ?? err.message}`);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="auth-wrap">
      <form className="card" onSubmit={onSubmit}>
        <h1>선생님으로 가입</h1>
        <p className="muted">{user?.email} 계정으로 가입해요. 다른 선생님께 받은 <b>초대 코드</b>가 있어야 가입할 수 있어요.</p>
        <label>
          이름 (학생들에게 보여요)
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={30} placeholder="예: 김선생" required />
        </label>
        <label>
          초대 코드
          <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="ABCDE-23456" autoComplete="off" spellCheck={false} required />
        </label>
        {error && <p className="error">{error}</p>}
        <button className="btn primary" type="submit" disabled={busy}>{busy ? '확인 중…' : '가입하기'}</button>
        <p className="muted small">학생이라면 가입하지 말고, 선생님께 받은 아이디(학번)와 비밀번호로 로그인하세요.</p>
        <button type="button" className="link" onClick={logout}>로그아웃</button>
      </form>
    </div>
  );
}

// 계정 문서가 없으면 교사 가입(초대 코드), 학번이 비어 있는 학생이면 이름/학번 입력
export default function ProfileSetupPage() {
  const { user, profile, completeProfile, logout } = useAuth();
  const navigate = useNavigate();
  const [displayName, setDisplayName] = useState(profile?.displayName ?? user?.displayName ?? '');
  const [studentId, setStudentId] = useState(profile?.studentId ?? '');
  const [error, setError] = useState('');

  if (!user) return <Navigate to="/login" replace />;
  if (!profile) return <TeacherJoin />;
  // 이미 입력이 끝났거나 교사라면 대시보드로
  if (profile.role === 'teacher' || (profile.studentId && profile.displayName)) {
    return <Navigate to="/" replace />;
  }

  const onSubmit = async (e) => {
    e.preventDefault();
    if (!/^\d{4,5}$/.test(studentId)) return setError('학번은 숫자 4~5자리로 입력해 주세요. (예: 30215)');
    try {
      await completeProfile({ displayName: displayName.trim(), studentId });
      navigate('/', { replace: true });
    } catch (err) {
      setError(`저장 실패: ${err.code ?? err.message}`);
    }
  };

  return (
    <div className="auth-wrap">
      <form className="card" onSubmit={onSubmit}>
        <h1>프로필 입력</h1>
        <p className="muted">선생님이 누구인지 알 수 있도록 이름과 학번을 입력해 주세요.</p>
        <label>
          이름
          <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} required />
        </label>
        <label>
          학번
          <input value={studentId} onChange={(e) => setStudentId(e.target.value)} placeholder="예: 30215" inputMode="numeric" required />
        </label>
        {error && <p className="error">{error}</p>}
        <button className="btn primary" type="submit">저장하고 시작하기</button>
        <button type="button" className="link" onClick={logout}>다른 계정으로 로그인</button>
      </form>
    </div>
  );
}
