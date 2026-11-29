import { useEffect, useState } from 'react';
import { AlarmClock, ExternalLink, KeyRound, Search, School } from 'lucide-react';
import { NeisError, saveSchoolSettings, searchSchools, useNeisSyncStatus, useSchoolSettings } from '../neis';
import { formatDateTime } from '../util/dates';

export default function SchoolSettingsPage() {
  const saved = useSchoolSettings();
  const [key, setKey] = useState('');
  const [name, setName] = useState('');
  const [results, setResults] = useState(null);
  const [picked, setPicked] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [autoSync, setAutoSync] = useState(true);
  const sync = useNeisSyncStatus();

  useEffect(() => {
    if (saved) {
      setKey(saved.apiKey ?? '');
      setAutoSync(saved.autoSync !== false);
      setPicked({ atptCode: saved.atptCode, schoolCode: saved.schoolCode, schoolName: saved.schoolName, kind: saved.kind, region: saved.region ?? '' });
    }
  }, [saved]);

  const onSearch = async (e) => {
    e.preventDefault();
    if (name.trim().length < 2) return setErr('학교 이름을 두 글자 이상 입력해 주세요.');
    setBusy(true);
    setErr('');
    setMsg('');
    try {
      const list = await searchSchools(name, key.trim());
      setResults(list);
      if (!list.length) setErr('검색 결과가 없어요. 학교 이름을 다시 확인해 주세요.');
    } catch (e2) {
      setErr(e2 instanceof NeisError ? e2.message : `검색 실패: ${e2.message}`);
    } finally {
      setBusy(false);
    }
  };

  const onSave = async () => {
    if (!picked) return setErr('학교를 골라 주세요.');
    setBusy(true);
    setErr('');
    try {
      await saveSchoolSettings({ ...picked, apiKey: key.trim(), autoSync });
      setMsg('저장했어요. 이제 학급 달력과 시간표에서 나이스 자료를 가져올 수 있어요.');
    } catch (e2) {
      setErr(`저장 실패: ${e2.code ?? e2.message}`);
    } finally {
      setBusy(false);
    }
  };

  if (saved === undefined) return <div className="muted">불러오는 중…</div>;
  return (
    <section className="panel">
      <h2><School size={18} className="h-icon" /> 학교 설정 (나이스 연동)</h2>
      <p className="muted small">
        나이스 교육정보 개방 포털의 학사일정과 시간표를 가져오려면 우리 학교와 API 키가 필요해요. 키와 학교 정보는 교사만 볼 수 있게 저장돼요.
      </p>

      <label>
        <span className="row nowrap"><KeyRound size={16} /> 나이스 API 키</span>
        <input value={key} onChange={(e) => setKey(e.target.value)} placeholder="나이스 포털에서 발급받은 인증키" autoComplete="off" spellCheck={false} />
      </label>
      <p className="muted small">키가 없으면 한 번에 5건까지만 받아져요. 키는 무료이고 몇 분이면 받을 수 있어요.</p>
      <details className="key-guide" open={!saved?.apiKey}>
        <summary>나이스 API 키 받는 방법</summary>
        <ol>
          <li>
            <a href="https://open.neis.go.kr/portal/mainPage.do" target="_blank" rel="noopener noreferrer">나이스 교육정보 개방 포털 <ExternalLink size={12} /></a>에
            들어가 오른쪽 위 <b>로그인</b>을 눌러요. 따로 회원가입 없이 <b>구글·카카오·네이버</b> 계정으로 로그인하면 돼요.
          </li>
          <li>
            위 메뉴 <b>활용가이드 → 인증키 신청</b>으로 가거나, 로그인한 채로{' '}
            <a href="https://open.neis.go.kr/portal/myPage/actKeyPage.do?tabIdx=1" target="_blank" rel="noopener noreferrer">인증키 발급 화면 <ExternalLink size={12} /></a>을 눌러요.
          </li>
          <li>신청서에 활용 용도를 <b>교육</b> 등으로 고르고, 내용에 <i>"학급 운영 사이트에서 학사일정·시간표 조회"</i>처럼 짧게 적은 뒤 신청해요.</li>
          <li>발급된 인증키(영문·숫자가 섞인 긴 글자)를 <b>복사</b>해서 위 <b>나이스 API 키</b> 칸에 붙여 넣어요. 나중에도 포털의 인증키 발급 내역에서 다시 볼 수 있어요.</li>
          <li>아래에서 우리 학교를 찾아 고르고 <b>저장</b>하면 끝이에요.</li>
        </ol>
        <p className="muted small">키는 비밀번호처럼 다른 사람과 나누지 마세요. 이 사이트에서는 선생님 본인만 볼 수 있게 저장돼요. 포털 화면이 바뀌었으면 포털의 '활용가이드'를 참고하세요.</p>
      </details>

      <form className="row" onSubmit={onSearch}>
        <input className="grow" value={name} onChange={(e) => setName(e.target.value)} placeholder="학교 이름 (예: 서울고등학교)" aria-label="학교 이름" />
        <button className="btn" type="submit" disabled={busy}><Search size={16} /> {busy ? '찾는 중…' : '학교 찾기'}</button>
      </form>

      {results && results.length > 0 && (
        <ul className="item-list school-list">
          {results.map((r) => (
            <li key={`${r.atptCode}-${r.schoolCode}`}>
              <label className={`check-card ${picked?.schoolCode === r.schoolCode ? 'on' : ''}`}>
                <input type="radio" name="school" checked={picked?.schoolCode === r.schoolCode} onChange={() => setPicked(r)} />
                <span className="item-main">
                  <span className="item-title">{r.schoolName} <span className="tag muted-tag">{r.kind}</span></span>
                  <span className="muted small">{r.region} · {r.address}</span>
                </span>
              </label>
            </li>
          ))}
        </ul>
      )}

      {picked && (
        <p className="info">
          선택한 학교: <b>{picked.schoolName}</b> ({picked.kind}{picked.region ? ` · ${picked.region}` : ''})
        </p>
      )}
      <label className="row nowrap check-line">
        <input type="checkbox" checked={autoSync} onChange={(e) => setAutoSync(e.target.checked)} />
        <span><AlarmClock size={16} /> 매일 아침 7시에 나이스 학사일정·이번 주 시간표를 모든 반에 자동으로 반영</span>
      </label>
      <p className="muted small">
        API 키가 있어야 동작해요. 학사일정은 나이스에서 가져온 일정만 바뀌고 직접 넣은 일정은 그대로예요.
        시간표는 과목만 바뀌고 교시 시간은 그대로예요 (주말에는 다음 주 시간표). 반 이름이 "3학년 1반"처럼 되어 있어야 해요.
      </p>
      {err && <p className="error">{err}</p>}
      {msg && <p className="info">{msg}</p>}
      <div><button className="btn primary" onClick={onSave} disabled={busy || !picked}>저장</button></div>

      {sync && (
        <div className={`sync-status ${sync.ok ? '' : 'bad'}`}>
          <b>마지막 자동 갱신: {formatDateTime(sync.at)}</b> {sync.ok ? '· 성공' : '· 실패'}
          {sync.message && <p className="small">{sync.message}</p>}
          {sync.classes?.length > 0 && (
            <ul className="small">
              {sync.classes.map((c) => <li key={c.name}>{c.name}: {c.summary}</li>)}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
