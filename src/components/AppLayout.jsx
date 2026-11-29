import { useEffect, useMemo, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutGrid,
  Users,
  School,
  Library,
  Megaphone,
  Vote,
  HeartHandshake,
  CalendarCheck,
  Armchair,
  CalendarDays,
  Clock,
  UserPlus,
  KeyRound,
  CircleHelp,
  LogOut,
  Search,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  X,
  Network,
  ClipboardList,
  Ticket,
  ClipboardCheck,
  Download,
  ChevronDown,
  Settings,
  MessageCircleWarning,
  Palette,
  ToggleRight,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { InstallButton } from './InstallApp';
import { useBadgeEffects, useBadges } from '../badges';
import { applyTheme, clearTheme, useBrand } from '../brand';
import { useOptions } from '../options';
import LiveBar from './LiveBar';
import { FEATURES } from '../features';
import { ClassPicker } from './ClassGate';

const COLLAPSE_KEY = 'sidebar-collapsed';

function readCollapsed() {
  try {
    return localStorage.getItem(COLLAPSE_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * 메뉴 구성 (2단계): 홈 + 묶음(소통·생활·일정·학생 관리·설정). 역할에 따라 항목이 달라짐
 * 묶음은 접었다 폈다 하고, 지금 보고 있는 화면의 묶음이 열림
 */
function buildSections({ isTeacher, isAdmin, hasPassword, opts }) {
  const sections = [
    { id: 'home', items: [{ to: '/', label: '홈', icon: LayoutGrid, end: true }] },
    {
      id: 'talk', title: '소통', icon: Megaphone,
      items: [
        { to: '/notices', label: '알림장', icon: Megaphone },
        { to: '/polls', label: '설문·투표', icon: Vote },
        { to: '/counsel', label: isTeacher ? '상담함' : '상담', icon: HeartHandshake },
        ...(isTeacher ? [] : [{ to: '/info', label: '기초 조사', icon: ClipboardCheck }]),
      ],
    },
    {
      id: 'life', title: '생활', icon: CalendarCheck,
      items: [
        { to: '/attendance', label: isTeacher ? '출결' : '출석 체크', icon: CalendarCheck },
        { to: '/seating', label: isTeacher ? '자리 배치' : '자리표', icon: Armchair },
        ...(opts.duties ? [{ to: '/duties/role', label: isTeacher ? '1인 1역' : '내 역할', icon: ClipboardList }] : []),
        { to: '/duties/clean', label: isTeacher ? '청소 당번' : '내 청소', icon: Sparkles },
        { to: '/relations', label: isTeacher ? '교우 관계' : '친구 조사', icon: Network },
      ],
    },
    {
      id: 'plan', title: '일정', icon: CalendarDays,
      items: [
        { to: '/calendar', label: '학급 달력', icon: CalendarDays },
        { to: '/timetable', label: '시간표', icon: Clock },
      ],
    },
  ];
  if (isTeacher && FEATURES.lessons) {
    sections.push({ id: 'lessons', title: '수업', icon: Library, items: [{ to: '/teacher/lessons', label: '수업 관리', icon: Library }] });
  }
  if (isTeacher) {
    sections.push({
      id: 'students', title: '학생 관리', icon: Users,
      items: [
        { to: '/teacher/students', label: '학생 명단', icon: Users },
        { to: '/teacher/accounts', label: '계정 만들기', icon: UserPlus },
        { to: '/info', label: '학생 기초 조사', icon: ClipboardCheck },
        { to: '/teacher/classes', label: '반 관리', icon: School },
      ],
    });
  }
  const settingItems = [];
  if (isTeacher) settingItems.push({ to: '/teacher/options', label: '기능 켜기·끄기', icon: ToggleRight });
  if (isTeacher) settingItems.push({ to: '/teacher/brand', label: '사이트 이름·로고·색', icon: Palette });
  if (isTeacher) settingItems.push({ to: '/teacher/school', label: '학교 설정 (나이스)', icon: School });
  if (isAdmin) settingItems.push({ to: '/teacher/invites', label: '선생님 초대', icon: Ticket });
  if (hasPassword) settingItems.push({ to: '/change-password', label: '비밀번호 변경', icon: KeyRound });
  if (settingItems.length) sections.push({ id: 'settings', title: '설정', icon: Settings, items: settingItems });
  return sections;
}

const matches = (item, pathname) => (item.end ? pathname === item.to : pathname === item.to || pathname.startsWith(`${item.to}/`));

export function usePageTitle() {
  const { pathname } = useLocation();
  if (pathname.startsWith('/teacher/classes')) return '반 관리';
  if (pathname.startsWith('/teacher/school')) return '학교 설정';
  if (pathname.startsWith('/teacher/brand')) return '사이트 이름·로고·색';
  if (pathname.startsWith('/teacher/invites')) return '선생님 초대';
  if (pathname.startsWith('/notices')) return '알림장';
  if (pathname.startsWith('/polls')) return '설문·투표';
  if (pathname.startsWith('/counsel')) return '상담';
  if (pathname.startsWith('/attendance')) return '출결';
  if (pathname.startsWith('/checkin')) return '출석';
  if (pathname.startsWith('/seating')) return '자리표';
  if (pathname.startsWith('/relations')) return '교우 관계';
  if (pathname.startsWith('/duties/role')) return '1인 1역';
  if (pathname.startsWith('/duties')) return '청소 당번';
  if (pathname === '/teacher/options') return '기능 켜기·끄기';
  if (pathname.startsWith('/feedback')) return '오류·건의';
  if (pathname.startsWith('/info')) return '기초 조사';
  if (pathname.startsWith('/calendar')) return '학급 달력';
  if (pathname.startsWith('/timetable')) return '시간표';
  if (pathname === '/teacher/lessons/new') return '새 차시';
  if (pathname.endsWith('/edit')) return '차시 수정';
  if (pathname.startsWith('/teacher/lessons')) return '수업 관리';
  if (pathname.startsWith('/lessons/')) return '수업';
  return (
    {
      '/': '홈',
      '/teacher/students': '학생 명단',
      '/teacher/accounts': '학생 계정 만들기',
      '/change-password': '비밀번호 변경',
      '/help': '도움말',
    }[pathname] ?? ''
  );
}

export default function AppLayout() {
  const { user, profile, isTeacher, isAdmin, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const title = usePageTitle();

  const [collapsed, setCollapsed] = useState(readCollapsed);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [q, setQ] = useState('');
  const [openGroups, setOpenGroups] = useState(() => new Set());

  const hasPassword = user?.providerData.some((p) => p.providerId === 'password');
  const options = useOptions(); // 선생님이 켠 기능 (1인 1역 등)
  const opts = options ?? {};
  const sections = useMemo(() => buildSections({ isTeacher, isAdmin, hasPassword, opts }), [isTeacher, isAdmin, hasPassword, opts.duties]);
  // 알림 숫자 (메뉴 빨간 배지, 탭 제목, 앱 아이콘)
  const badges = useBadges();
  const totalBadge = Object.values(badges).reduce((a, b) => a + b, 0);
  const brand = useBrand(); // 선생님이 정한 사이트 이름·로고
  useBadgeEffects(totalBadge, brand.name);
  useEffect(() => { applyTheme(brand.theme); }, [brand.theme]);
  useEffect(() => clearTheme, []);
  const badgeOf = (items) => items.reduce((n, i) => n + (badges[i.to] ?? 0), 0);

  // 검색어로 메뉴 걸러내기
  const filtered = useMemo(() => {
    const k = q.trim();
    if (!k) return sections;
    return sections
      .map((s) => ({ ...s, items: s.items.filter((i) => i.label.includes(k)) }))
      .filter((s) => s.items.length);
  }, [sections, q]);

  useEffect(() => setMobileOpen(false), [pathname]);
  // 지금 화면이 들어 있는 묶음을 펼침 (다른 묶음은 접어서 메뉴를 짧게)
  useEffect(() => {
    const g = sections.find((s) => s.title && s.items.some((i) => matches(i, pathname)));
    // 화면을 옮기면 그 화면의 묶음만 펼침 (다른 묶음은 접어서 메뉴를 짧게). 직접 연 묶음은 그대로 둠
    if (g) setOpenGroups(new Set([g.id]));
  }, [pathname, sections]);

  const toggleCollapsed = () => {
    setCollapsed((c) => {
      try {
        localStorage.setItem(COLLAPSE_KEY, c ? '0' : '1');
      } catch {
        /* 저장 불가 환경 무시 */
      }
      return !c;
    });
  };

  const onSearchKey = (e) => {
    if (e.key === 'Enter') {
      const first = filtered[0]?.items[0];
      if (first) {
        navigate(first.to);
        setQ('');
      }
    }
  };

  // 첫 로그인 비밀번호 변경 중에는 메뉴 없이 화면만.
  // (컴포넌트 구조는 그대로 두고 메뉴만 숨겨야 본문이 다시 그려지지 않음)
  const bare = !!profile?.mustChangePassword;

  const isCollapsed = collapsed && !mobileOpen;
  const name = profile?.displayName || (isTeacher ? '선생님' : '');
  const initial = (name || user?.email || '?').charAt(0).toUpperCase();

  return (
    <div className={`shell ${isCollapsed ? 'collapsed' : ''} ${bare ? 'bare' : ''}`}>
      {mobileOpen && <div className="scrim" onClick={() => setMobileOpen(false)} />}

      {!bare && <aside className={`sidebar ${mobileOpen ? 'open' : ''}`} aria-label="주 메뉴">
        <div className="brand">
          <div className="logo" aria-hidden="true">{brand.emoji}</div>
          <span className="brand-name">{brand.name}</span>
          <button className="icon-btn collapse-btn" onClick={toggleCollapsed} title={collapsed ? '메뉴 펼치기' : '메뉴 접기'}>
            {collapsed ? <PanelLeftOpen size={20} /> : <PanelLeftClose size={20} />}
          </button>
          <button className="icon-btn close-btn" onClick={() => setMobileOpen(false)} title="메뉴 닫기">
            <X size={20} />
          </button>
        </div>

        <label className="search" title="메뉴 검색">
          <Search size={18} />
          <input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onSearchKey} placeholder="메뉴 검색" />
        </label>

        <nav className="nav">
          {filtered.map((s) => {
            const items = s.items.map((i) => (
              <NavLink key={i.to} to={i.to} end={i.end} className="nav-item" title={i.label}>
                <i.icon size={20} strokeWidth={1.75} />
                <span>{i.label}</span>
                {badges[i.to] > 0 && <b className="nav-badge" aria-label={`새 알림 ${badges[i.to]}개`}>{badges[i.to]}</b>}
              </NavLink>
            ));
            // 홈, 또는 검색 중이거나 아이콘만 보이는 접힌 사이드바: 묶음 없이 바로
            if (!s.title) return <div key={s.id} className="nav-top">{items}</div>;
            if (q.trim() || isCollapsed) {
              return <div key={s.id} className="nav-section">{!isCollapsed && <div className="nav-title">{s.title}</div>}{items}</div>;
            }
            const isOpen = openGroups.has(s.id);
            const here = s.items.some((i) => matches(i, pathname));
            return (
              <div key={s.id} className={`nav-group ${isOpen ? 'open' : ''} ${here ? 'here' : ''}`}>
                <button type="button" className="nav-group-head" aria-expanded={isOpen} onClick={() => setOpenGroups((o) => {
                  const n = new Set(o);
                  if (isOpen) n.delete(s.id);
                  else n.add(s.id);
                  return n;
                })}>
                  <s.icon size={20} strokeWidth={1.75} />
                  <span>{s.title}</span>
                  {!isOpen && badgeOf(s.items) > 0 && <b className="nav-badge" aria-label={`새 알림 ${badgeOf(s.items)}개`}>{badgeOf(s.items)}</b>}
                  <ChevronDown size={16} className="chev" />
                </button>
                {isOpen && <div className="nav-group-items">{items}</div>}
              </div>
            );
          })}
          {filtered.length === 0 && <p className="nav-empty">일치하는 메뉴가 없어요</p>}
        </nav>

        <div className="nav-bottom">
          <InstallButton className="nav-item install-nav">
            <Download size={18} strokeWidth={1.75} />
            <span>앱 설치</span>
          </InstallButton>
          <NavLink to="/feedback" className="nav-item" title="앱 오류 신고·건의하기">
            <MessageCircleWarning size={18} strokeWidth={1.75} />
            <span>오류·건의</span>
            {badges['/feedback'] > 0 && <b className="nav-badge" aria-label={`새 글 ${badges['/feedback']}개`}>{badges['/feedback']}</b>}
          </NavLink>
          <NavLink to="/help" className="nav-item" title="도움말">
            <CircleHelp size={18} strokeWidth={1.75} />
            <span>도움말</span>
          </NavLink>
          <button className="nav-item" onClick={logout} title="로그아웃">
            <LogOut size={18} strokeWidth={1.75} />
            <span>로그아웃</span>
          </button>
        </div>
      </aside>}

      <div className="content">
        {!bare && <header className="content-header">
          <button className="icon-btn menu-btn" onClick={() => setMobileOpen(true)} title={totalBadge ? `메뉴 열기 (새 알림 ${totalBadge}개)` : '메뉴 열기'}>
            {totalBadge > 0 && <span className="menu-dot" aria-hidden="true" />}
            <Menu size={22} />
          </button>
          <h1>{title}</h1>
          <ClassPicker />
          <InstallButton className="btn small install-head-btn" label="앱 설치" />
          <div className="me">
            <span className="role">{isTeacher ? '교사' : '학생'}</span>
            <span className="me-name">
              {name}
              {profile?.studentId && <small> {profile.studentId}</small>}
            </span>
            <span className="avatar">{initial}</span>
          </div>
        </header>}
        {!bare && FEATURES.lessons && <LiveBar />}
        <main className="content-body">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
