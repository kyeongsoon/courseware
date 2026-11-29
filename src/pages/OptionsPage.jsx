import { useState } from 'react';
import { ToggleRight } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { OPTIONAL, setOption, useOptions } from '../options';

export default function OptionsPage() {
  const { user } = useAuth();
  const opts = useOptions();
  const [err, setErr] = useState('');
  if (opts === undefined) return <div className="muted">불러오는 중…</div>;
  return (
    <section className="panel">
      <h2><ToggleRight size={18} className="h-icon" /> 기능 켜기·끄기</h2>
      <p className="muted small">필요한 기능만 켜서 쓰세요. 켜면 내 메뉴와 내 반 학생 화면에 나타나고, 끄면 숨겨져요. (끄더라도 만들어 둔 내용은 지워지지 않아요)</p>
      <ul className="option-list">
        {Object.entries(OPTIONAL).map(([key, o]) => (
          <li key={key}>
            <label className="option-row">
              <input type="checkbox" checked={!!opts[key]} aria-label={o.label}
                onChange={async (e) => {
                  setErr('');
                  try { await setOption(user.uid, key, e.target.checked); } catch (e2) { setErr(`저장하지 못했어요: ${e2.code ?? e2.message}`); }
                }} />
              <span><b>{o.label}</b><br /><span className="muted small">{o.desc}</span></span>
            </label>
          </li>
        ))}
      </ul>
      {err && <p className="error">{err}</p>}
    </section>
  );
}
