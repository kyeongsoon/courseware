import { useEffect, useState } from 'react';
import { Palette, RotateCcw } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { DEFAULT_BRAND, EMOJIS, MAX_NAME, THEMES, applyTheme, saveBrand, useBrand } from '../brand';

// 선생님: 사이트 이름·로고 바꾸기 (내 반 학생에게도 이 이름으로 보임)
export default function BrandPage() {
  const { user } = useAuth();
  const brand = useBrand();
  const [name, setName] = useState(brand.name);
  const [emoji, setEmoji] = useState(brand.emoji);
  const [theme, setTheme] = useState(brand.theme);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  useEffect(() => {
    setName(brand.name);
    setEmoji(brand.emoji);
    setTheme(brand.theme);
  }, [brand.name, brand.emoji, brand.theme]);
  // 고르는 동안 바로 보여 주고, 저장 안 하고 나가면 원래 색으로
  useEffect(() => { applyTheme(theme); }, [theme]);
  useEffect(() => () => applyTheme(brand.theme), [brand.theme]);

  const save = async (next) => {
    const n = next?.name ?? name;
    if (!n.trim()) return setErr('이름을 적어 주세요.');
    setErr('');
    try {
      await saveBrand(user.uid, { name: n, emoji: next?.emoji ?? emoji, theme: next?.theme ?? theme });
      setMsg(next ? '기본 이름과 색으로 되돌렸어요.' : '저장했어요. 내 반 학생들에게도 이 이름과 색으로 보여요.');
    } catch (e) {
      setErr(`저장하지 못했어요: ${e.code ?? e.message}`);
    }
  };

  return (
    <section className="panel brand-page">
      <h2><Palette size={18} className="h-icon" /> 사이트 이름·로고·색</h2>
      <p className="muted small">사이드바 위쪽과 브라우저 탭에 보이는 이름과 화면 전체 색이에요. 선생님 반 학생들 화면에도 똑같이 보여요. (로그인 화면과 휴대폰 홈 화면 앱 이름은 'Hello, Class!' 그대로예요)</p>
      <div className="brand-preview" aria-label="미리보기">
        <div className="logo" aria-hidden="true">{emoji}</div>
        <span className="brand-name">{name || DEFAULT_BRAND.name}</span>
      </div>
      <label>이름 <span className="muted small">({name.length}/{MAX_NAME})</span>
        <input value={name} maxLength={MAX_NAME} onChange={(e) => { setName(e.target.value); setMsg(''); }} placeholder="예: 3학년 1반 꿈나무교실" aria-label="사이트 이름" />
      </label>
      <div>
        <span className="label-like">로고</span>
        <div className="emoji-pick" role="radiogroup" aria-label="로고 이모지">
          {EMOJIS.map((e) => (
            <button key={e} type="button" role="radio" aria-checked={emoji === e} className={`emoji-btn ${emoji === e ? 'on' : ''}`} onClick={() => { setEmoji(e); setMsg(''); }}>{e}</button>
          ))}
          <input className="emoji-custom" value={EMOJIS.includes(emoji) ? '' : emoji} maxLength={8} onChange={(e) => e.target.value && setEmoji(e.target.value)} placeholder="직접" aria-label="이모지 직접 입력" />
        </div>
      </div>
      <div>
        <span className="label-like">색</span>
        <div className="theme-pick" role="radiogroup" aria-label="색 테마">
          {Object.entries(THEMES).map(([k, t]) => (
            <button key={k} type="button" role="radio" aria-checked={theme === k} aria-label={t.label} className={`theme-btn ${theme === k ? 'on' : ''}`}
              style={{ background: t.bg }} onClick={() => { setTheme(k); setMsg(''); }}>
              <span className="theme-dot" style={{ background: t.primary }} />{t.label}
            </button>
          ))}
        </div>
      </div>
      {err && <p className="error">{err}</p>}
      {msg && <p className="info">{msg}</p>}
      <div className="row">
        <button className="btn primary" onClick={() => save()}>저장</button>
        <button className="btn" onClick={() => save(DEFAULT_BRAND)}><RotateCcw size={15} /> 기본으로</button>
      </div>
    </section>
  );
}
