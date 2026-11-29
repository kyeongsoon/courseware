import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';

// 안드로이드 크롬의 '앱 설치' 요청을 미리 잡아 두었다가 설치 버튼에서 씀 (components/InstallApp.jsx)
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  window.__installPrompt = e;
  window.dispatchEvent(new Event('hc-installable'));
});

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// 홈 화면 설치용 서비스 워커 (배포된 사이트에서만, 로컬 개발·에뮬레이터에서는 끔)
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}
