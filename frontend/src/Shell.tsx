import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Navigate, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeftRight,
  ArrowRight,
  Bell,
  BookOpen,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  Compass,
  FolderOpen,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageCircle,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  Shield,
  Sparkles,
  Star,
  Sun,
  UserRound,
  Users,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { useAuth } from './auth';
import { useWorkspace } from './hooks/useWorkspace';
import { authService } from './services/authService';
import { MeetingPage } from './pages/MeetingPage';
import { exchangeService } from './services/exchangeService';
import { notificationService } from './services/notificationService';
import { getJitsiMeetingUrl, sessionService } from './services/sessionService';
import { skillsService } from './services/skillsService';
import { ChatbotWidget } from './ChatbotWidget';
import { Avatar, Brand, Empty, ErrorState, Modal, Pill, WorkspaceSkeleton } from './ui';
import Dashboard, { ActivityList } from './Dashboard';
import {
  Achievements,
  Admin,
  Community,
  Exchanges,
  Explore,
  LearningRoomPage,
  LearningOverview,
  Matching,
  Messages,
  MySkills,
  NotificationsPage,
  ProfilePage,
  ResourcesPage,
  Schedule,
  SkillDetailsPage,
  SettingsPage,
  TeachingOverview,
  WalletPage,
} from './Pages';
import type {
  MatchResult,
  ProficiencyLevel,
  Profile,
  SkillDirection,
  UserSkillWithDetails,
  WorkspaceData,
} from './types/database';

const sections = [
  {
    title: 'WORKSPACE',
    links: [
      ['Overview', '/', LayoutDashboard],
      ['Explore Skills', '/explore', Compass],
      ['My Learning', '/learning', BookOpen],
      ['My Teaching', '/teaching', GraduationCap],
      ['Messages', '/messages', MessageCircle],
      ['Meetings', '/schedule', CalendarDays],
      ['Resources', '/resources', FolderOpen],
      ['Community', '/community', Users],
    ],
  },
  { title: 'ACCOUNT', links: [['Settings', '/settings', Settings]] },
] as const;

const allLinks = sections.flatMap((s) => [...s.links]);

export type Launch = (
  key: string,
  info?: { person?: Profile; match?: MatchResult; skill?: UserSkillWithDetails; date?: string; exchangeId?: string }
) => void;

export type Notify = (message: string) => void;

export function Shell() {
  const { user } = useAuth();
  const { data, loading, error, refresh } = useWorkspace();
  const navigate = useNavigate();
  const location = useLocation();

  const [mobile, setMobile] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => localStorage.getItem('skillswap-sidebar-collapsed') === 'true');
  const [darkMode, setDarkMode] = useState(() => {
    const saved = localStorage.getItem('skillswap-theme');
    return saved ? saved === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
  });
  const [menu, setMenu] = useState('');
  const [toast, setToast] = useState('');
  const [search, setSearch] = useState('');
  const [dialog, setDialog] = useState<null | {
    key: string;
    person?: Profile;
    match?: MatchResult;
    skill?: UserSkillWithDetails;
    date?: string;
    exchangeId?: string;
  }>(null);

  const searchRef = useRef<HTMLInputElement>(null);
  const topRef = useRef<HTMLElement>(null);
  const checkedOnboarding = useRef<string | null>(null);
  const seenNotificationIds = useRef<Set<string> | null>(null);
  const notificationRows = data?.notifications;

  useEffect(() => {
    document.documentElement.dataset.theme = darkMode ? 'dark' : 'light';
    localStorage.setItem('skillswap-theme', darkMode ? 'dark' : 'light');
  }, [darkMode]);

  useEffect(() => {
    localStorage.setItem('skillswap-sidebar-collapsed', String(sidebarCollapsed));
  }, [sidebarCollapsed]);

  useEffect(() => {
    if (!notificationRows) return;
    const ids = new Set(notificationRows.map((notification) => notification.id));
    if (seenNotificationIds.current) {
      const newest = notificationRows.find((notification) => !seenNotificationIds.current?.has(notification.id) && !notification.is_read);
      if (newest) {
        const timer = window.setTimeout(() => setToast(newest.title), 0);
        if (localStorage.getItem('skillswap-desktop-notifications') === 'true' && 'Notification' in window && Notification.permission === 'granted') {
          new Notification(newest.title, { body: newest.body || 'SkillSwap has a new update.', tag: newest.id });
        }
        seenNotificationIds.current = ids;
        return () => window.clearTimeout(timer);
      }
    }
    seenNotificationIds.current = ids;
  }, [notificationRows]);

  useEffect(() => {
    const id = queueMicrotask(() => {
      setMenu('');
      setMobile(false);
    });
    return () => void id;
  }, [location.pathname]);

  useEffect(() => {
    if (!user || !data || checkedOnboarding.current === user.id) return;
    checkedOnboarding.current = user.id;
    if (!data.viewer.onboarded) {
      navigate('/onboarding', { replace: true });
    } else if (['/login', '/register'].includes(location.pathname)) {
      navigate('/', { replace: true });
    }
  }, [data, user, navigate, location.pathname]);

  useEffect(() => {
    function key(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (window.matchMedia('(max-width: 580px)').matches) {
          navigate('/explore');
          setMenu('');
        } else {
          searchRef.current?.focus();
        }
      }
      if (e.key === 'Escape') {
        setMenu('');
        setMobile(false);
      }
    }
    const resize = () => {
      if (window.innerWidth > 810) setMobile(false);
    };
    const outside = (e: PointerEvent) => {
      if (!topRef.current?.contains(e.target as Node)) setMenu('');
    };
    document.addEventListener('keydown', key);
    document.addEventListener('pointerdown', outside);
    window.addEventListener('resize', resize);
    return () => {
      document.removeEventListener('keydown', key);
      document.removeEventListener('pointerdown', outside);
      window.removeEventListener('resize', resize);
    };
  }, [navigate]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(''), 3500);
    return () => clearTimeout(timer);
  }, [toast]);

  const launch: Launch = (key, info) => {
    setMenu('');
    setDialog({ key, ...info });
  };

  const notify: Notify = (message) => setToast(message);
  const openMatch = (match: MatchResult) => launch('partner', { person: match.person, match });

  const label =
    allLinks.find(([, p]) => p === location.pathname)?.[0] ||
    (
      {
        '/admin': 'Admin Dashboard',
        '/onboarding': 'Onboarding',
        '/learning-room': 'Learning Room',
        '/notifications': 'Notifications',
        '/meetings': 'Meetings',
        '/recorded-videos': 'Recorded Videos',
        '/pdf-resources': 'PDF Resources',
      } as Record<string, string>
    )[location.pathname] ||
    (location.pathname.startsWith('/skills/') ? 'Skill details' : '') ||
    (location.pathname === '/skills' ? 'My Skills' : '') ||
    'Workspace';

  const notifications = data?.notifications ?? [];
  const unreadNotifications = notifications.filter((n) => !n.is_read).length;
  const searchResults =
    search.trim() && data
      ? data.userSkills
          .filter(
            (s) =>
              s.direction === 'teach' &&
              `${s.name} ${data.profiles.find((p) => p.id === s.user_id)?.full_name ?? ''}`
                .toLowerCase()
                .includes(search.toLowerCase())
          )
          .slice(0, 5)
      : [];

  function submitSearch(e: FormEvent) {
    e.preventDefault();
    if (search.trim()) {
      navigate('/explore?q=' + encodeURIComponent(search.trim()));
      setMenu('');
      searchRef.current?.blur();
    }
  }

  async function logout() {
    await authService.signOut();
    setDialog(null);
    navigate('/');
    setToast('You’re signed out.');
  }

  async function markAllNotificationsRead() {
    if (!user) return;
    await notificationService.markAllAsRead(user.id);
    await refresh();
  }

  async function markOneNotificationRead(id: string) {
    await notificationService.markAsRead(id);
    await refresh();
  }

  const profile = data?.viewer;

  return (
    <div className={'app ' + (sidebarCollapsed ? 'sidebar-collapsed' : '')}>
      <a
        href="#main"
        className="skip-link"
        onClick={(e) => {
          e.preventDefault();
          const main = document.getElementById('main');
          main?.setAttribute('tabindex', '-1');
          main?.focus();
        }}
      >
        Skip to content
      </a>

      {mobile && <button className="mobile-backdrop" onClick={() => setMobile(false)} aria-label="Close navigation" />}

      <aside className={'sidebar ' + (mobile ? 'mobile-open' : '')}>
        <div className="sidebar-brand">
        <NavLink to="/" aria-label="SkillSwap overview">
          <Brand />
        </NavLink>
        <button className="icon-btn sidebar-collapse" aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'} title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'} onClick={() => setSidebarCollapsed((collapsed) => !collapsed)}>
          {sidebarCollapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
        </button>
        </div>
        <nav className="sidebar-nav" aria-label="Main navigation">
          {sections.map((section) => (
            <div className="nav-group" key={section.title}>
              <p>{section.title}</p>
              {section.links.map(([text, url, Icon]) => (
                <NavLink key={url} end={url === '/'} to={url} title={text} className={({ isActive }) => 'nav-item ' + (isActive ? 'active' : '')}>
                  <Icon size={17} strokeWidth={1.8} />
                  <span>{text}</span>
                </NavLink>
              ))}
            </div>
          ))}
          {profile?.role === 'admin' && (
            <NavLink to="/admin" className="nav-item">
              <Shield size={17} /> Admin Dashboard
            </NavLink>
          )}
        </nav>

        <div className="sidebar-bottom">
          <button className="sidebar-user" onClick={() => navigate('/profile')} title={profile?.full_name || 'SkillSwap'}>
            <Avatar person={profile} size={34} />
            <span>
              <strong>{profile?.full_name || 'SkillSwap'}</strong>
              <small>Learning workspace</small>
            </span>
            <ChevronRight size={15} />
          </button>
        </div>
      </aside>

      <div className="main-shell">
        <header className="topbar" ref={topRef}>
          <div className="breadcrumb">
            <button className="icon-btn menu-btn" aria-label={mobile ? 'Close navigation' : 'Open navigation'} aria-expanded={mobile} onClick={() => setMobile(!mobile)}>
              {mobile ? <X size={22} /> : <Menu size={22} />}
            </button>
            <span>Workspace</span>
            <ChevronRight size={14} />
            <strong>{label}</strong>
          </div>

          <div className="top-actions">
            <div className="global-search">
              <form onSubmit={submitSearch}>
                <Search size={17} />
                <input
                  ref={searchRef}
                  placeholder="Search anything…"
                  aria-label="Global search"
                  value={search}
                  onFocus={() => setMenu('search')}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setMenu('search');
                  }}
                />
                <kbd>{navigator.platform.includes('Mac') ? '⌘ K' : 'Ctrl K'}</kbd>
              </form>
              {menu === 'search' && search.trim() && (
                <div className="popover search-results">
                  <h3>Search results</h3>
                  {searchResults.length ? (
                    searchResults.map((s) => (
                      <button
                        key={s.id}
                        onClick={() => {
                          navigate('/explore?q=' + encodeURIComponent(s.name));
                          setMenu('');
                        }}
                      >
                        <BookOpen size={16} />
                        <span>
                          {s.name}
                          <small>{data?.profiles.find((p) => p.id === s.user_id)?.full_name}</small>
                        </span>
                        <ArrowRight size={15} />
                      </button>
                    ))
                  ) : (
                    <p>No skills match this search.</p>
                  )}
                </div>
              )}
            </div>

            <button className="icon-btn search-mobile" aria-label="Explore search" onClick={() => navigate('/explore')}>
              <Search size={20} />
            </button>

            <button className="icon-btn theme-toggle" aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'} title={darkMode ? 'Switch to light mode' : 'Switch to dark mode'} onClick={() => setDarkMode((enabled) => !enabled)}>
              {darkMode ? <Sun size={19} /> : <Moon size={19} />}
            </button>

            <div className="top-control">
              <button
                className="icon-btn bell"
                aria-label={`Notifications${unreadNotifications ? `, ${unreadNotifications} unread` : ''}`}
                aria-expanded={menu === 'notifications'}
                onClick={() => setMenu(menu === 'notifications' ? '' : 'notifications')}
              >
                <Bell size={20} />
                {unreadNotifications > 0 && <span className="notification-count">{unreadNotifications > 99 ? '99+' : unreadNotifications}</span>}
              </button>
              {menu === 'notifications' && (
                <div className="popover notification-pop">
                  <div className="panel-top">
                    <h3>Notifications {unreadNotifications > 0 ? `(${unreadNotifications})` : ''}</h3>
                    {unreadNotifications > 0 && (
                      <button className="text-btn" onClick={() => void markAllNotificationsRead()}>
                        Mark all read
                      </button>
                    )}
                  </div>
                  <ActivityList rows={notifications.slice(0, 6)} onRead={(id) => void markOneNotificationRead(id)} />
                  <NavLink className="notification-all-link" to="/notifications" onClick={() => setMenu('')}>Open notification center <ArrowRight size={14} /></NavLink>
                </div>
              )}
            </div>

            <div className="top-divider" />

            <div className="top-control">
              <button
                className="top-user"
                aria-label="Account menu"
                aria-expanded={menu === 'profile'}
                onClick={() => setMenu(menu === 'profile' ? '' : 'profile')}
              >
                <Avatar person={profile} size={34} />
                <span>{profile?.full_name || 'Account'}</span>
                <ChevronDown size={14} />
              </button>
              {menu === 'profile' && (
                <div className="popover profile-pop">
                  <div>
                    <strong>{profile?.full_name || 'SkillSwap'}</strong>
                    <small>{user?.email}</small>
                  </div>
                  <NavLink to="/profile">
                    <UserRound size={16} /> My profile
                  </NavLink>
                  <NavLink to="/settings">
                    <Settings size={16} /> Settings
                  </NavLink>
                  <button onClick={() => launch('signout')}>
                    <LogOut size={16} /> Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main id="main" className="main-content">
          {loading ? (
            <WorkspaceSkeleton />
          ) : error ? (
            <ErrorState error={error} retry={() => void refresh()} />
          ) : data ? (
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0.7, y: 5 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.18 }}
            >
              <Routes>
                <Route path="/meeting/:sessionId" element={<MeetingPage data={data} notify={notify} refresh={async () => { await refresh(); }} />} />
                <Route path="/" element={<Dashboard data={data} openMatch={openMatch} launch={launch} />} />
                <Route path="/explore" element={<Explore data={data} launch={launch} />} />
                <Route path="/skills/:skillId" element={<SkillDetailsPage data={data} launch={launch} />} />
                <Route path="/skills" element={<MySkills data={data} launch={launch} refresh={refresh} notify={notify} />} />
                <Route path="/learning" element={<LearningOverview data={data} />} />
                <Route path="/teaching" element={<TeachingOverview data={data} launch={launch} />} />
                <Route path="/resources" element={<ResourcesPage data={data} refresh={refresh} notify={notify} />} />
                <Route path="/resources/videos" element={<ResourcesPage data={data} mode="videos" refresh={refresh} notify={notify} />} />
                <Route path="/resources/pdfs" element={<ResourcesPage data={data} mode="pdfs" refresh={refresh} notify={notify} />} />
                <Route path="/notifications" element={<NotificationsPage data={data} refresh={refresh} notify={notify} />} />
                <Route path="/recorded-videos" element={<ResourcesPage data={data} mode="videos" refresh={refresh} notify={notify} />} />
                <Route path="/pdf-resources" element={<ResourcesPage data={data} mode="pdfs" refresh={refresh} notify={notify} />} />
                <Route path="/matches" element={<Matching data={data} openMatch={openMatch} />} />
                <Route path="/exchanges" element={<Exchanges data={data} refresh={refresh} notify={notify} launch={launch} />} />
                <Route path="/messages" element={<Messages data={data} />} />
                <Route path="/learning-room" element={<LearningRoomPage data={data} refresh={refresh} notify={notify} launch={launch} />} />
                <Route path="/schedule" element={<Schedule data={data} launch={launch} />} />
                <Route path="/meetings" element={<Schedule data={data} launch={launch} />} />
                <Route path="/wallet" element={<WalletPage data={data} />} />
                <Route path="/community" element={<Community data={data} />} />
                <Route path="/achievements" element={<Achievements data={data} />} />
                <Route path="/profile" element={<ProfilePage data={data} refresh={refresh} notify={notify} />} />
                <Route path="/onboarding" element={<ProfilePage data={data} refresh={refresh} notify={notify} onboard />} />
                <Route path="/settings" element={<SettingsPage data={data} launch={launch} notify={notify} />} />
                <Route path="/assistant" element={<Navigate to="/" replace />} />
                <Route path="/admin" element={<Admin data={data} />} />
                <Route
                  path="*"
                  element={
                    <Empty
                      title="Page not found"
                      action={
                        <NavLink to="/" className="btn primary">
                          Back to overview
                        </NavLink>
                      }
                    />
                  }
                />
              </Routes>
            </motion.div>
          ) : null}
        </main>
      </div>

      {dialog && (
        <Modal
          title={
            (
              {
                skill: dialog.skill ? 'Edit skill' : 'Add a skill',
                session: 'Schedule a session',
                'start-now': 'Start a session now',
                exchange: 'Request an exchange',
                partner: 'Learning partner',
                signout: 'Sign out?',
              } as Record<string, string>
            )[dialog.key] || 'SkillSwap'
          }
          close={() => setDialog(null)}
        >
          {dialog.key === 'signout' ? (
            <ActionForm submit="Sign out" onSubmit={logout}>
              <p className="muted">You can sign back in any time. Your progress is saved.</p>
            </ActionForm>
          ) : data && dialog.key === 'partner' && dialog.person ? (
            <PartnerDetail
              data={data}
              person={dialog.person}
              match={dialog.match}
              launch={launch}
              close={() => setDialog(null)}
            />
          ) : data ? (
            <WorkspaceForm
              dialog={dialog}
              data={data}
              refresh={refresh}
              notify={notify}
              close={() => setDialog(null)}
            />
          ) : null}
        </Modal>
      )}

      <ChatbotWidget />

      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.18 }}
            className="toast"
            role="status"
          >
            <Check size={17} />
            {toast}
            <button aria-label="Dismiss message" onClick={() => setToast('')}>
              <X size={15} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function ActionForm({
  children,
  submit,
  onSubmit,
  disabled = false,
}: {
  children: ReactNode;
  submit: string;
  onSubmit: (fd: FormData) => Promise<void>;
  disabled?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <form
      className="form-stack"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError('');
        try {
          await onSubmit(new FormData(e.currentTarget));
        } catch (err) {
          if (err instanceof Error) {
            setError(err.message);
          } else if (typeof err === 'string' && err.trim()) {
            setError(err);
          } else if (err && typeof err === 'object' && 'message' in err && typeof err.message === 'string' && err.message.trim()) {
            setError(err.message);
          } else {
            console.error('Form submission failed with an unexpected error value:', err);
            setError('The request failed unexpectedly. Check the browser console and try again.');
          }
        } finally {
          setBusy(false);
        }
      }}
    >
      {children}
      {error && <ErrorState error={error} />}
      <button className="btn primary" type="submit" disabled={busy || disabled}>
        {busy ? 'Saving…' : submit}
      </button>
    </form>
  );
}

function PartnerDetail({
  data,
  person,
  match,
  launch,
  close,
}: {
  data: WorkspaceData;
  person: Profile;
  match?: MatchResult;
  launch: Launch;
  close: () => void;
}) {
  const navigate = useNavigate();
  const skills = data.userSkills.filter((s) => s.user_id === person.id);
  const rating = data.ratingsByUser[person.id];

  return (
    <div className="partner-detail">
      <div className="partner-head">
        <Avatar person={person} size={64} />
        <div>
          <h3>{person.full_name}</h3>
          <p>{person.headline || 'SkillSwap member'}</p>
          {rating && rating.reviewCount > 0 && (
            <small style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: '#b45309', marginTop: 4 }}>
              <Star size={13} fill="#f59e0b" color="#f59e0b" />
              {rating.averageRating} ({rating.reviewCount} {rating.reviewCount === 1 ? 'review' : 'reviews'})
            </small>
          )}
        </div>
        {match && <Pill>{match.score}% match</Pill>}
      </div>
      <p>{person.bio || 'This member hasn’t added a bio yet.'}</p>
      {match && (
        <div className="match-reason">
          <Sparkles size={17} />
          {match.reason}
        </div>
      )}
      <div className="detail-fields">
        <div>
          <b>Teaches</b>
          <span>{skills.filter((s) => s.direction === 'teach').map((s) => s.name).join(', ') || 'Not listed'}</span>
        </div>
        <div>
          <b>Wants to learn</b>
          <span>{skills.filter((s) => s.direction === 'learn').map((s) => s.name).join(', ') || 'Not listed'}</span>
        </div>
        <div>
          <b>Availability</b>
          <span>{person.availability || 'Ask for availability'}</span>
        </div>
        <div>
          <b>Languages</b>
          <span>{person.languages || 'Not listed'}</span>
        </div>
      </div>
      <div className="button-row">
        <button className="btn primary" onClick={() => launch('exchange', { person, match })}>
          <ArrowLeftRight size={16} /> Request exchange
        </button>
        <button
          className="btn secondary"
          onClick={() => {
            close();
            navigate('/messages?partner=' + encodeURIComponent(person.id));
          }}
        >
          <MessageCircle size={16} /> Message
        </button>
        <button className="btn secondary" onClick={() => launch('session', { person, match })}>
          <CalendarDays size={16} /> Schedule
        </button>
      </div>
    </div>
  );
}

function WorkspaceForm({
  dialog,
  data,
  refresh,
  notify,
  close,
}: {
  dialog: { key: string; person?: Profile; skill?: UserSkillWithDetails; match?: MatchResult; date?: string; exchangeId?: string };
  data: WorkspaceData;
  refresh: () => Promise<WorkspaceData | null>;
  notify: Notify;
  close: () => void;
}) {
  const navigate = useNavigate();
  const k = dialog.key;
  const s = dialog.skill;
  const m = dialog.match;
  const acceptedExchanges = data.exchanges.filter((exchange) => exchange.status === 'accepted');
  const suggestedExchange = acceptedExchanges.find((exchange) => dialog.exchangeId === exchange.id) ||
    acceptedExchanges.find((exchange) => dialog.person && [exchange.sender_id, exchange.receiver_id].includes(dialog.person.id));
  const [exchangeId, setExchangeId] = useState(dialog.exchangeId || suggestedExchange?.id || '');

  const categories = [
    ...new Set([...data.skillsCatalog.map((c) => c.category), ...data.userSkills.map((us) => us.category)]),
  ].sort();

  const fields =
    k === 'skill' ? (
      <>
        <label>
          Skill name
          <input name="name" list="skill-catalog-names" required defaultValue={s?.name} placeholder="e.g. Python" maxLength={80} />
          <datalist id="skill-catalog-names">
            {data.skillsCatalog.map((c) => (
              <option key={c.id} value={c.name} />
            ))}
          </datalist>
        </label>
        <div className="form-grid">
          <label>
            I want to
            <select name="direction" defaultValue={s?.direction || 'teach'}>
              <option value="teach">Teach this skill</option>
              <option value="learn">Learn this skill</option>
            </select>
          </label>
          <label>
            Experience level
            <select name="level" defaultValue={s?.proficiency_level || 'Beginner'}>
              <option value="Beginner">Beginner</option>
              <option value="Intermediate">Intermediate</option>
              <option value="Advanced">Advanced</option>
            </select>
          </label>
        </div>
        <label>
          Category
          <input name="category" list="skill-categories" required defaultValue={s?.category} placeholder="e.g. Engineering" maxLength={50} />
          <datalist id="skill-categories">
            {categories.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </label>
        <label>
          Description
          <textarea name="description" defaultValue={s?.description} rows={3} maxLength={900} />
        </label>
      </>
    ) : k === 'session' || k === 'start-now' ? (
      <>
        <label>Accepted skill exchange
          <select name="exchange" required value={exchangeId} onChange={(event) => setExchangeId(event.target.value)}>
            <option value="">Select an accepted exchange</option>
            {acceptedExchanges.map((exchange) => {
              const otherId = exchange.sender_id === data.viewer.id ? exchange.receiver_id : exchange.sender_id;
              const other = data.profiles.find((person) => person.id === otherId);
              return <option key={exchange.id} value={exchange.id}>{other?.full_name || 'Exchange partner'} · {exchange.offered_skill_name} ↔ {exchange.wanted_skill_name}</option>;
            })}
          </select>
        </label>
        {acceptedExchanges.length === 0 && <p className="muted">Accept a skill exchange before scheduling or starting a session.</p>}
        {k === 'session' && <>
          <label>Session title (optional)
            <input name="title" defaultValue={`${m?.teaches.name || s?.name || 'Skill exchange'} session`} maxLength={120} />
          </label>
          <div className="form-grid">
            <label>Session date
              <input type="date" name="date" defaultValue={dialog.date || ''} required />
            </label>
            <label>Start time<input type="time" name="time" required /></label>
          </div>
          <label>Duration
            <select name="duration" defaultValue="60">
              {[30, 45, 60].map((minutes) => <option key={minutes} value={minutes}>{minutes} minutes</option>)}
            </select>
          </label>
        </>}
        {k === 'start-now' && <p className="muted">A live meeting room will open right after the session is created. Your exchange partner can join from their session list.</p>}
      </>
    ) : (
      <>
        <p className="muted">Propose a two-way exchange with {dialog.person?.full_name}.</p>
        <label>
          What you can teach
          <input
            name="offered"
            defaultValue={
              m?.offered?.name ||
              data.userSkills.find((us) => us.user_id === data.viewer.id && us.direction === 'teach')?.name ||
              ''
            }
            required
            maxLength={80}
          />
        </label>
        <label>
          What you want to learn
          <input
            name="wanted"
            defaultValue={
              m?.teaches.name || s?.name ||
              data.userSkills.find((us) => us.user_id === dialog.person?.id && us.direction === 'teach')?.name ||
              ''
            }
            required
            maxLength={80}
          />
        </label>
        <label>
          Introduce yourself
          <textarea name="message" rows={4} maxLength={1200} placeholder="What would you like to work on together?" />
        </label>
      </>
    );

  return (
    <ActionForm
      submit={k === 'skill' ? 'Save skill' : k === 'session' ? 'Book Session' : k === 'start-now' ? 'Start Now' : 'Send request'}
      disabled={(k === 'session' || k === 'start-now') && acceptedExchanges.length === 0}
      onSubmit={async (fd) => {
        if (k === 'skill') {
          const input = {
            name: String(fd.get('name')),
            category: String(fd.get('category')),
            direction: String(fd.get('direction')) as SkillDirection,
            proficiency_level: String(fd.get('level')) as ProficiencyLevel,
            description: String(fd.get('description') ?? ''),
          };
          if (s) {
            await skillsService.updateUserSkill(data.viewer.id, s.id, input);
          } else {
            await skillsService.addUserSkill(data.viewer.id, input);
          }
          await refresh();
          notify('Skill saved.');
        } else if (k === 'session') {
          const exchange = acceptedExchanges.find((item) => item.id === String(fd.get('exchange')));
          if (!exchange) throw new Error('Choose an accepted skill exchange first.');
          const date = String(fd.get('date') ?? '');
          const time = String(fd.get('time') ?? '');
          if (!date || !time) throw new Error('Choose a session date and start time.');
          const startsAt = new Date(`${date}T${time}`);
          if (!Number.isFinite(startsAt.getTime()) || startsAt.getTime() <= Date.now()) {
            throw new Error('Choose a date and time in the future.');
          }
          const partnerId = exchange.sender_id === data.viewer.id ? exchange.receiver_id : exchange.sender_id;
          const skillName = `${exchange.wanted_skill_name} / ${exchange.offered_skill_name}`;
          await sessionService.scheduleSession(data.viewer.id, data.viewer.full_name, {
            partnerId,
            exchangeRequestId: exchange.id,
            title: String(fd.get('title')),
            skillName,
            startsAt: startsAt.toISOString(),
            durationMinutes: Number(fd.get('duration')),
          });
          await refresh();
          notify('Session booked. Your exchange partner has been notified.');
        } else if (k === 'start-now') {
          const exchange = acceptedExchanges.find((item) => item.id === String(fd.get('exchange')));
          if (!exchange) throw new Error('Choose an accepted skill exchange first.');
          const meetingTab = window.open('about:blank', '_blank');
          try {
            const result = await sessionService.startNow(data.viewer.id, data.viewer.full_name, exchange);
            if (meetingTab && !meetingTab.closed) {
              meetingTab.opener = null;
              meetingTab.location.replace(getJitsiMeetingUrl(result.session.meeting_room_id));
            }
            await refresh();
            notify(result.created ? 'Your live session is ready.' : 'Opening the active session for this exchange.');
            close();
            navigate(`/meeting/${result.session.id}`);
            return;
          } catch (cause) {
            meetingTab?.close();
            throw cause;
          }
        } else {
          if (!dialog.person) throw new Error('Select a partner.');
          await exchangeService.sendRequest(data.viewer.id, data.viewer.full_name, {
            receiverId: dialog.person.id,
            offeredSkillName: String(fd.get('offered')),
            wantedSkillName: String(fd.get('wanted')),
            offeredSkillId: m?.offered?.skill_id ?? null,
            wantedSkillId: m?.teaches.skill_id ?? s?.skill_id ?? null,
            message: String(fd.get('message') ?? ''),
          });
          await refresh();
          notify('Exchange request sent.');
        }
        close();
      }}
    >
      {fields}
    </ActionForm>
  );
}
