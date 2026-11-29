import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Monitor, Share, Smartphone, X } from 'lucide-react';

/**
 * 휴대폰 홈 화면에 'Hello, Class!' 아이콘 추가 안내
 * - 안드로이드(크롬·엣지 등): '앱 설치' 버튼 한 번으로 설치
 * - 아이폰·아이패드(사파리): 공유 → 홈 화면에 추가 (애플이 버튼 설치를 막아 둬서 안내만)
 * - 그 밖의 브라우저: 메뉴 → 홈 화면에 추가
 * 이미 앱으로 열었으면 아무것도 안 보임. '닫기'는 이 기기에 기억
 */
const KEY = 'hc-install-dismissed';
const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
export const isIos = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && typeof document !== 'undefined' && 'ontouchend' in document);
const isMobile = isIos || /Android|Mobile/.test(ua);
export const isStandalone = () => window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;

export function useInstall() {
  const [prompt, setPrompt] = useState(() => window.__installPrompt ?? null);
  const [installed, setInstalled] = useState(isStandalone());
  useEffect(() => {
    const on = () => setPrompt(window.__installPrompt ?? null);
    const done = () => { setInstalled(true); setPrompt(null); };
    window.addEventListener('hc-installable', on);
    window.addEventListener('appinstalled', done);
    return () => {
      window.removeEventListener('hc-installable', on);
      window.removeEventListener('appinstalled', done);
    };
  }, []);
  const install = async () => {
    if (!prompt) return false;
    prompt.prompt();
    const { outcome } = await prompt.userChoice;
    window.__installPrompt = null;
    setPrompt(null);
    return outcome === 'accepted';
  };
  return { canPrompt: !!prompt, installed, install };
}

export function InstallSteps({ desktop = !isMobile }) {
  if (desktop) {
    return (
      <ol className="install-steps">
        <li><b>크롬</b>이나 <b>엣지</b>로 이 사이트를 열어요.</li>
        <li>주소창 오른쪽 끝의 <b>설치 아이콘</b>(<Monitor size={14} className="inline-ic" />)을 누르거나, ⋮ 메뉴 → <b>앱 설치</b>를 눌러요.</li>
        <li>휴대폰은 휴대폰으로 이 사이트에 들어와서 같은 버튼을 누르면 안내가 나와요.</li>
      </ol>
    );
  }
  if (isIos) {
    return (
      <ol className="install-steps">
        <li><b>사파리</b>로 이 사이트를 열어요 (카톡 안의 브라우저라면 오른쪽 아래 <b>⋯ → Safari로 열기</b>).</li>
        <li>아래(아이패드는 위)의 <b>공유 버튼</b> <Share size={15} className="inline-ic" />을 눌러요.</li>
        <li><b>홈 화면에 추가</b>를 누르고, 오른쪽 위 <b>추가</b>를 눌러요.</li>
      </ol>
    );
  }
  return (
    <ol className="install-steps">
      <li><b>크롬</b>(또는 삼성 인터넷)으로 이 사이트를 열어요.</li>
      <li>오른쪽 위 <b>⋮ 메뉴</b>(삼성 인터넷은 아래 <b>≡</b>)를 눌러요.</li>
      <li><b>홈 화면에 추가</b> 또는 <b>앱 설치</b>를 눌러요.</li>
    </ol>
  );
}

// 설치 버튼: 누르면 (안드로이드·크롬) 바로 설치 창, 아니면 기기에 맞는 방법 안내 창
export function InstallButton({ className = 'btn small', label = '앱 설치', children }) {
  const { canPrompt, installed, install } = useInstall();
  const [open, setOpen] = useState(false);
  if (installed) return null;
  const onClick = async () => {
    if (canPrompt && (await install())) return;
    setOpen(true);
  };
  return (
    <>
      <button type="button" className={className} onClick={onClick} title="휴대폰·컴퓨터에 앱으로 설치">
        {children ?? <><Download size={16} /> {label}</>}
      </button>
      {open && createPortal(
        <div className="modal-back" onClick={() => setOpen(false)}>
          <div className="modal" role="dialog" aria-label="앱으로 설치하기" onClick={(e) => e.stopPropagation()}>
            <div className="panel-head">
              <h2><Smartphone size={18} className="h-icon" /> 앱으로 설치하기</h2>
              <button className="icon-btn" onClick={() => setOpen(false)} title="닫기"><X size={20} /></button>
            </div>
            <div className="install-head">
              <img src="/icons/icon-192.png" alt="" width="44" height="44" />
              <p className="muted small">홈 화면(바탕화면)에 👋 아이콘이 생기고, 누르면 주소창 없이 앱처럼 열려요.</p>
            </div>
            <InstallSteps />
          </div>
        </div>,
        document.body, // 화면 위 머리글 안에 그리면 머리글 효과 때문에 창이 화면 전체를 덮지 못함
      )}
    </>
  );
}

// 홈 화면 카드: 휴대폰에서, 아직 설치 안 했고, 닫지 않았을 때만
export default function InstallCard() {
  const { canPrompt, installed, install } = useInstall();
  const [hidden, setHidden] = useState(() => {
    try {
      return localStorage.getItem(KEY) === '1';
    } catch {
      return false;
    }
  });
  const [steps, setSteps] = useState(false);
  if (installed || hidden || (!isMobile && !canPrompt)) return null;
  const close = () => {
    setHidden(true);
    try { localStorage.setItem(KEY, '1'); } catch { /* 기억 못 해도 됨 */ }
  };
  return (
    <section className="panel install-card">
      <button className="icon-btn install-close" onClick={close} title="닫기"><X size={18} /></button>
      <div className="install-head">
        <img src="/icons/icon-192.png" alt="" width="44" height="44" />
        <div>
          <b>휴대폰 홈 화면에 앱처럼 추가하기</b>
          <p className="muted small">아이콘을 누르면 주소창 없이 바로 열려요.</p>
        </div>
      </div>
      {canPrompt ? (
        <button className="btn primary" onClick={install}><Download size={16} /> 앱 설치</button>
      ) : steps ? <InstallSteps /> : (
        <button className="btn" onClick={() => setSteps(true)}><Smartphone size={16} /> 추가하는 방법 보기</button>
      )}
    </section>
  );
}
