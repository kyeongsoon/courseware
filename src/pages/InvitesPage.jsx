import { useState } from 'react';
import { Copy, Link2, Plus, Ticket, Trash2 } from 'lucide-react';
import { VALID_DAYS, cancelInvite, createInvite, joinUrl, useInvites } from '../invites';
import { formatDateTime } from '../util/dates';

// 관리자 교사: 다른 선생님을 초대하는 코드 만들기 (1인 1코드)
export default function InvitesPage() {
  const list = useInvites();
  const [memo, setMemo] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [made, setMade] = useState('');

  const onCreate = async (e) => {
    e.preventDefault();
    setBusy(true);
    setMsg('');
    try {
      const code = await createInvite(memo);
      setMade(code);
      setMemo('');
    } catch (err) {
      setMsg(`실패: ${err.code ?? err.message}`);
    } finally {
      setBusy(false);
    }
  };
  const copy = async (text, what) => {
    try {
      await navigator.clipboard.writeText(text);
      setMsg(`${what}를 복사했어요.`);
    } catch {
      setMsg(text);
    }
  };
  const status = (x) => {
    if (x.usedBy) return <span className="tag done">가입함</span>;
    if ((x.expiresAt?.toMillis?.() ?? 0) < Date.now()) return <span className="tag muted-tag">기한 지남</span>;
    return <span className="tag warn">아직 안 씀</span>;
  };

  return (
    <section className="panel">
      <h2><Ticket size={18} className="h-icon" /> 선생님 초대</h2>
      <p className="muted small">
        초대 코드는 <b>한 사람이 한 번만</b> 쓸 수 있고 {VALID_DAYS}일 뒤에 만료돼요. 받은 선생님이 Google 계정으로 로그인해서 코드를 넣으면 교사 계정이 만들어져요.
        가입한 선생님은 <b>자기가 만든 반과 학생만</b> 보고, 이 선생님의 반·학생은 볼 수 없어요.
      </p>
      <form className="row" onSubmit={onCreate}>
        <input className="grow" value={memo} onChange={(e) => setMemo(e.target.value)} maxLength={40} placeholder="누구에게 줄 코드인지 메모 (예: 2학년 3반 박선생님)" aria-label="메모" />
        <button className="btn primary" disabled={busy}><Plus size={16} /> 초대 코드 만들기</button>
      </form>
      {made && (
        <div className="invite-made">
          <span className="muted small">새 초대 코드</span>
          <code className="invite-code">{made}</code>
          <div className="row">
            <button className="btn small" onClick={() => copy(made, '코드')}><Copy size={14} /> 코드 복사</button>
            <button className="btn small" onClick={() => copy(joinUrl(made), '가입 링크')}><Link2 size={14} /> 가입 링크 복사</button>
          </div>
        </div>
      )}
      {msg && <p className="info">{msg}</p>}

      <h3 className="rel-sub">만든 코드 ({list?.length ?? 0})</h3>
      {list === undefined ? <p className="muted">불러오는 중…</p> : list.length === 0 ? <p className="muted">아직 없어요.</p> : (
        <div className="table-wrap">
          <table>
            <thead><tr><th>코드</th><th>메모</th><th>상태</th><th>가입한 선생님</th><th>만든 날 / 기한</th><th /></tr></thead>
            <tbody>
              {list.map((x) => (
                <tr key={x.code}>
                  <td><code>{x.code}</code></td>
                  <td>{x.memo || <span className="muted">-</span>}</td>
                  <td>{status(x)}</td>
                  <td>{x.usedBy ? <>{x.usedName} <span className="muted small">{x.usedEmail}</span><div className="muted small">{formatDateTime(x.usedAt)}</div></> : <span className="muted">-</span>}</td>
                  <td className="small">{formatDateTime(x.createdAt)}<div className="muted">~ {formatDateTime(x.expiresAt)}</div></td>
                  <td className="right">
                    {!x.usedBy && (
                      <button className="icon-btn" title="코드 취소" onClick={() => confirm(`${x.code} 코드를 취소할까요? 더 이상 가입에 쓸 수 없어요.`) && cancelInvite(x.code)}><Trash2 size={16} /></button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
