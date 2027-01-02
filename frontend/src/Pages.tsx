import { useEffect, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowRight,
  Bell,
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Coins,
  ExternalLink,
  Ellipsis,
  FileText,
  Flame,
  GraduationCap,
  LockKeyhole,
  Plus,
  Paperclip,
  Search,
  Send,
  Shield,
  Sparkles,
  Star,
  Trophy,
  Trash2,
  X,
  Upload,
  Video,
  Wallet as WalletIcon,
} from 'lucide-react';
import { useMessages } from './hooks/useMessages';
import { LearningRoomLMS } from './components/LearningRoomLMS';
import { authService } from './services/authService';
import { exchangeService } from './services/exchangeService';
import { messagingService } from './services/messagingService';
import { formatFileSize } from './services/learningResourceService';
import { notificationService } from './services/notificationService';
import { profileService } from './services/profileService';
import { reviewService } from './services/reviewService';
import { sessionService } from './services/sessionService';
import { skillsService } from './services/skillsService';
import { ActionForm, type Launch, type Notify } from './Shell';
import { Avatar, Empty, ErrorState, Heading, Loading, Modal, Pill } from './ui';
import { SessionRow } from './Dashboard';
import { completion, formatDate, matches, nameOf } from './model';
import type { ExchangeRequest, MatchResult, Message, Session, WorkspaceData } from './types/database';

function SearchInput({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <label className="search-field">
      <Search size={18} />
      <input aria-label={placeholder} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

function Tabs({ values, value, set }: { values: string[]; value: string; set: (v: string) => void }) {
  return (
    <div className="tabs" role="group" aria-label="View filters">
      {values.map((v) => (
        <button key={v} aria-pressed={value === v} className={value === v ? 'selected' : ''} onClick={() => set(v)}>
          {v}
        </button>
      ))}
    </div>
  );
}

function Add({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button className="btn primary" onClick={onClick}>
      <Plus size={17} />
      {children}
    </button>
  );
}

function safeUrl(s: string) {
  try {
    const u = new URL(s);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : '';
  } catch {
    return '';
  }
}

function LinkedText({ text }: { text: string }) {
  return (
    <>
      {text.split(/(https?:\/\/[^\s]+)/g).map((v, i) =>
        safeUrl(v) ? (
          <a key={i} href={safeUrl(v)} target="_blank" rel="noreferrer">
            {v}
          </a>
        ) : (
          v
        )
      )}
    </>
  );
}

export function Explore({ data, launch }: { data: WorkspaceData; launch: Launch }) {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') || '';
  const [category, setCategory] = useState('All categories');
  const [level, setLevel] = useState('All levels');

  const teachSkills = data.userSkills.filter((s) => s.direction === 'teach' && s.user_id !== data.viewer.id);
  const allMatches = matches(data);

  const filtered = teachSkills.filter((s) => {
    const person = data.profiles.find((p) => p.id === s.user_id);
    const personLearnSkills = data.userSkills
      .filter((us) => us.user_id === s.user_id && us.direction === 'learn')
      .map((us) => us.name)
      .join(' ');
    const query = q.trim().toLowerCase();
    const matchesQuery =
      !query || `${s.name} ${s.category} ${person?.full_name ?? ''} ${personLearnSkills}`.toLowerCase().includes(query);

    return (
      (category === 'All categories' || s.category === category) &&
      (level === 'All levels' || s.proficiency_level === level) &&
      matchesQuery
    );
  });

  const categories = [...new Set(teachSkills.map((s) => s.category))].sort();
  const levels = [...new Set(teachSkills.map((s) => s.proficiency_level))];

  return (
    <>
      <Heading title="Explore Skills" description="Discover registered members, their teaching skills, and learning interests." />
      <section className="panel filter-bar">
        <SearchInput
          value={q}
          onChange={(next) => setParams(next ? { q: next } : {}, { replace: true })}
          placeholder="Search skills or member names…"
        />
        <select aria-label="Category" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option>All categories</option>
          {categories.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <select aria-label="Experience level" value={level} onChange={(e) => setLevel(e.target.value)}>
          <option>All levels</option>
          {levels.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </section>

      <p className="result-count">
        {filtered.length} {filtered.length === 1 ? 'skill' : 'skills'} found
      </p>

      {filtered.length ? (
        <div className="card-grid">
          {filtered.map((s) => {
            const p = data.profiles.find((pr) => pr.id === s.user_id);
            const learning = data.userSkills
              .filter((us) => us.user_id === s.user_id && us.direction === 'learn')
              .map((us) => us.name);
            const rating = p ? data.ratingsByUser[p.id] : undefined;

            return (
              <article className="panel content-card" key={s.id}>
                <div className="panel-top">
                  <span className="mini-icon mint">
                    <BookOpen size={19} />
                  </span>
                  <Pill tone="sky">{s.category}</Pill>
                </div>
                <h2>{s.name}</h2>
                <p>{s.description || 'Ask the teacher what you’ll cover.'}</p>
                {learning.length > 0 && (
                  <small className="muted" style={{ display: 'block', marginBottom: 10 }}>
                    Wants to learn: {learning.slice(0, 3).join(', ')}
                  </small>
                )}
                <div className="card-person">
                  <Avatar person={p} />
                  <div>
                    <strong>{p?.full_name}</strong>
                    <small>
                      {s.proficiency_level} · Offers teaching
                      {rating && rating.reviewCount > 0 ? ` · ★ ${rating.averageRating}` : ''}
                    </small>
                  </div>
                </div>
                <div className="button-row skill-card-actions">
                  <Link className="btn primary" to={`/skills/${s.id}`}>Skill details <ArrowRight size={15} /></Link>
                  <button className="btn secondary" onClick={() => launch('partner', { person: p, match: allMatches.find((m) => m.person.id === p?.id) })}>View profile</button>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <Empty title="No matching skills" detail="Try clearing a filter or searching for something else." />
      )}
    </>
  );
}

export function SkillDetailsPage({ data, launch }: { data: WorkspaceData; launch: Launch }) {
  const { skillId } = useParams();
  const skill = data.userSkills.find((item) => item.id === skillId && item.direction === 'teach');
  const teacher = skill ? data.profiles.find((person) => person.id === skill.user_id) : undefined;
  const rating = teacher ? data.ratingsByUser[teacher.id] : undefined;
  const match = teacher ? matches(data).find((item) => item.person.id === teacher.id) : undefined;
  const teacherSkills = teacher ? data.userSkills.filter((item) => item.user_id === teacher.id) : [];

  if (!skill || !teacher) return <Empty title="Skill not found" detail="This listing may have been removed or is no longer available." action={<Link className="btn secondary" to="/explore">Back to Explore Skills</Link>} />;

  return <>
    <div className="detail-breadcrumb"><Link to="/explore">Explore Skills</Link><ChevronRight size={14} /><span>{skill.category}</span></div>
    <Heading title={skill.name} description={skill.description || `Learn ${skill.name} from an experienced SkillSwap member.`} />
    <div className="page-columns skill-detail-layout">
      <section className="panel content-card skill-detail-main">
        <div className="skill-detail-cover"><span className="mini-icon"><BookOpen size={21} /></span><span>{skill.category}</span></div>
        <div className="detail-fields">
          <div><b>Experience level</b><span>{skill.proficiency_level}</span></div>
          <div><b>Teaching format</b><span>Schedule a one-to-one session</span></div>
          <div><b>What you can learn</b><span>{skill.description || `${skill.name} fundamentals and practical guidance`}</span></div>
          <div><b>Availability</b><span>{teacher.availability || 'Coordinate a time with the teacher'}</span></div>
        </div>
        <h2>Also shares</h2>
        <div className="skill-chip-list">{teacherSkills.filter((item) => item.direction === 'teach').map((item) => <span key={item.id}>{item.name}</span>)}</div>
        <h2>Interested in learning</h2>
        <div className="skill-chip-list">{teacherSkills.filter((item) => item.direction === 'learn').map((item) => <span key={item.id}>{item.name}</span>)}</div>
      </section>
      <aside className="panel content-card skill-teacher-card">
        <div className="card-person"><Avatar person={teacher} size={54} /><div><strong>{teacher.full_name}</strong><small>{teacher.headline || 'SkillSwap teacher'}</small></div></div>
        {rating && rating.reviewCount > 0 && <div className="rating-line"><Star size={15} fill="currentColor" /> <strong>{rating.averageRating}</strong><span>{rating.reviewCount} reviews</span></div>}
        <p>{teacher.bio || 'Connect with this teacher to talk about your goals and learning style.'}</p>
        {teacher.location && <small className="muted">{teacher.location}</small>}
        <div className="skill-detail-actions">
          <button className="btn primary" onClick={() => launch('exchange', { person: teacher, match, skill })}><ArrowLeftRight size={16} /> Request exchange</button>
          <button className="btn secondary" onClick={() => launch('session', { person: teacher, match, skill })}><CalendarDays size={16} /> Schedule a session</button>
          <Link className="btn secondary" to={`/messages?partner=${encodeURIComponent(teacher.id)}`}><Send size={15} /> Message teacher</Link>
        </div>
      </aside>
    </div>
  </>;
}

export function LearningOverview({ data }: { data: WorkspaceData }) {
  const mine = data.exchanges.filter((exchange) => exchange.sender_id === data.viewer.id || exchange.receiver_id === data.viewer.id);
  const active = mine.filter((exchange) => exchange.status === 'accepted');
  const pending = mine.filter((exchange) => exchange.status === 'pending');
  const upcoming = data.sessions.filter((session) => session.status === 'scheduled' && (session.partner_id === data.viewer.id || session.host_id === data.viewer.id)).sort((a, b) => a.starts_at.localeCompare(b.starts_at));

  return <>
    <Heading title="My Learning" description="Keep your learning exchanges and sessions moving." action={<Link className="btn primary" to="/explore"><Search size={15} /> Find a skill</Link>} />
    <div className="stats-grid learning-stats">
      {[{ label: 'Active exchanges', value: active.length }, { label: 'Requests in progress', value: pending.length }, { label: 'Upcoming sessions', value: upcoming.length }, { label: 'Completed sessions', value: data.sessions.filter((s) => s.status === 'completed' && s.partner_id === data.viewer.id).length }].map((item) => <section className="panel stat" key={item.label}><span className="stat-label">{item.label}</span><strong className="stat-value">{item.value}</strong></section>)}
    </div>
    <div className="page-columns learning-overview-grid">
      <section className="panel content-card"><div className="panel-top"><div><h2>Learning exchanges</h2><p>Your accepted and pending skill swaps.</p></div><Link className="text-btn" to="/exchanges">View requests <ArrowRight size={14} /></Link></div>
        {mine.length ? <div className="learning-list">{mine.slice(0, 6).map((exchange) => { const partnerId = exchange.sender_id === data.viewer.id ? exchange.receiver_id : exchange.sender_id; const partner = data.profiles.find((person) => person.id === partnerId); return <div className="learning-row" key={exchange.id}><Avatar person={partner} size={38} /><div><strong>{exchange.wanted_skill_name}</strong><small>with {partner?.full_name || 'SkillSwap member'} · Offering {exchange.offered_skill_name}</small></div><Pill tone={exchange.status === 'accepted' ? 'mint' : exchange.status === 'pending' ? 'amber' : 'neutral'}>{exchange.status}</Pill></div>; })}</div> : <Empty title="No learning exchanges yet" detail="Explore skills and send a request to get started." action={<Link className="btn secondary" to="/explore">Explore skills</Link>} />}
      </section>
      <section className="panel content-card"><div className="panel-top"><div><h2>Upcoming sessions</h2><p>Next steps in your learning.</p></div><Link className="text-btn" to="/learning-room">Open learning room <ArrowRight size={14} /></Link></div>
        {upcoming.length ? upcoming.slice(0, 4).map((session) => <SessionRow key={session.id} session={session} data={data} />) : <Empty title="No upcoming sessions" detail="Schedule a session with a learning partner." action={<Link className="btn secondary" to="/explore">Find a partner</Link>} />}
      </section>
    </div>
  </>;
}

export function TeachingOverview({ data, launch }: { data: WorkspaceData; launch: Launch }) {
  const offered = data.userSkills.filter((skill) => skill.user_id === data.viewer.id && skill.direction === 'teach');
  const requests = data.exchanges.filter((exchange) => exchange.receiver_id === data.viewer.id && exchange.status === 'pending');
  const learners = data.exchanges.filter((exchange) => exchange.receiver_id === data.viewer.id && exchange.status === 'accepted');
  const hosted = data.sessions.filter((session) => session.host_id === data.viewer.id);

  return <>
    <Heading title="My Teaching" description="Manage the skills you share and the people learning with you." action={<button className="btn primary" onClick={() => launch('skill')}><Plus size={15} /> Add a skill</button>} />
    <div className="stats-grid learning-stats">
      {[{ label: 'Skills offered', value: offered.length }, { label: 'Learner requests', value: requests.length }, { label: 'Active learners', value: learners.length }, { label: 'Sessions hosted', value: hosted.length }].map((item) => <section className="panel stat" key={item.label}><span className="stat-label">{item.label}</span><strong className="stat-value">{item.value}</strong></section>)}
    </div>
    <div className="page-columns teaching-overview-grid">
      <section className="panel content-card"><div className="panel-top"><div><h2>Your skill listings</h2><p>Skills other members can learn from you.</p></div><Link className="text-btn" to="/skills?tab=I%20teach">Manage listings <ArrowRight size={14} /></Link></div>
        {offered.length ? <div className="teaching-list">{offered.map((skill) => <div className="teaching-row" key={skill.id}><span className="mini-icon mint"><GraduationCap size={18} /></span><div><strong>{skill.name}</strong><small>{skill.category} · {skill.proficiency_level}</small></div><Link className="btn secondary" to="/skills?tab=I%20teach">Manage</Link></div>)}</div> : <Empty title="No teaching skills listed" detail="Add a skill you would like to share." action={<button className="btn secondary" onClick={() => launch('skill')}>Add your first skill</button>} />}
      </section>
      <section className="panel content-card"><div className="panel-top"><div><h2>Requests from learners</h2><p>Incoming requests to exchange skills.</p></div><Link className="text-btn" to="/exchanges">Open requests <ArrowRight size={14} /></Link></div>
        {requests.length ? <div className="learning-list">{requests.slice(0, 5).map((exchange) => { const learner = data.profiles.find((person) => person.id === exchange.sender_id); return <div className="learning-row" key={exchange.id}><Avatar person={learner} size={38} /><div><strong>{exchange.offered_skill_name} for {exchange.wanted_skill_name}</strong><small>{learner?.full_name || 'SkillSwap member'}</small></div><Pill tone="amber">Pending</Pill></div>; })}</div> : <Empty title="No new learner requests" detail="New requests will appear here." />}
      </section>
    </div>
  </>;
}

export function ResourcesPage({
  data,
  mode = 'all',
  refresh,
  notify,
}: {
  data: WorkspaceData;
  mode?: 'all' | 'pdfs' | 'videos';
  refresh: () => Promise<WorkspaceData | null>;
  notify: Notify;
}) {
  const initialTab = mode === 'videos' ? 'classes' : mode === 'pdfs' ? 'pdfs' : 'classes';
  return (
    <LearningRoomLMS
      data={data}
      refresh={refresh}
      notify={notify}
      initialTab={initialTab}
    />
  );
}

export function NotificationsPage({ data, refresh, notify }: { data: WorkspaceData; refresh: () => Promise<WorkspaceData | null>; notify: Notify }) {
  const [filter, setFilter] = useState('All');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const unread = data.notifications.filter((item) => !item.is_read).length;
  const list = data.notifications.filter((item) => filter === 'All' || !item.is_read);

  async function openNotification(id: string, link: string, isRead: boolean) {
    setError('');
    try {
      if (!isRead) await notificationService.markAsRead(id);
      await refresh();
      if (link.startsWith('/') && !link.startsWith('//')) navigate(link);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to update this notification.');
    }
  }

  async function markAllRead() {
    setBusy(true);
    setError('');
    try { await notificationService.markAllAsRead(data.viewer.id); await refresh(); notify('Notifications marked as read.'); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to update notifications.'); }
    finally { setBusy(false); }
  }

  async function clearAll() {
    setBusy(true);
    setError('');
    try { await notificationService.clearAll(data.viewer.id); await refresh(); notify('Notifications cleared.'); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to clear notifications.'); }
    finally { setBusy(false); }
  }

  return <>
    <Heading title="Notifications" description="Updates about your exchanges, messages, and learning sessions." action={<div className="button-row"><button className="btn secondary" disabled={!unread || busy} onClick={() => void markAllRead()}>Mark all read</button><button className="btn secondary" disabled={!data.notifications.length || busy} onClick={() => void clearAll()}><Trash2 size={14} /> Clear all</button></div>} />
    <div className="notification-summary"><span>{data.notifications.length} updates</span><span>{unread} unread</span></div>
    <Tabs values={['All', 'Unread']} value={filter} set={setFilter} />
    {error && <ErrorState error={error} />}
    {list.length ? <section className="panel notification-center">{list.map((item) => <article className={'notification-center-row ' + (!item.is_read ? 'unread' : '')} key={item.id}>
      <button className="notification-main" onClick={() => void openNotification(item.id, item.link, item.is_read)}>
        <span className="notification-type-icon"><Bell size={16} /></span>
        <span className="notification-copy"><strong>{item.title}</strong>{item.body && <small>{item.body}</small>}<time>{formatDate(item.created_at, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</time></span>
        {!item.is_read && <i className="unread-dot" aria-label="Unread" />}
      </button>
      {!item.is_read && <button className="text-btn notification-mark-one" disabled={busy} onClick={async () => { try { await notificationService.markAsRead(item.id); await refresh(); } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to update notification.'); } }}>Mark read</button>}
      <button className="icon-btn danger-icon" aria-label={`Clear ${item.title}`} disabled={busy} onClick={async () => { try { await notificationService.deleteNotification(data.viewer.id, item.id); await refresh(); } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to delete notification.'); } }}><X size={15} /></button>
    </article>)}</section> : <Empty title={filter === 'Unread' ? 'No unread notifications' : 'You are all caught up'} detail={filter === 'Unread' ? 'New activity will appear here.' : 'New messages and session updates will appear here.'} />}
  </>;
}

export function MySkills({
  data,
  launch,
  refresh,
  notify,
}: {
  data: WorkspaceData;
  launch: Launch;
  refresh: () => Promise<WorkspaceData | null>;
  notify: Notify;
}) {
  const [params] = useSearchParams();
  const [tab, setTab] = useState(params.get('tab') === 'I teach' ? 'I teach' : 'All skills');
  const [removeId, setRemoveId] = useState<string | null>(null);

  const mine = data.userSkills.filter(
    (s) => s.user_id === data.viewer.id && (tab === 'All skills' || s.direction === (tab === 'I teach' ? 'teach' : 'learn'))
  );

  return (
    <>
      <Heading
        title="My Skills"
        description="Show what you know and what you’re excited to learn."
        action={<Add onClick={() => launch('skill')}>Add skill</Add>}
      />
      <Tabs values={['All skills', 'I teach', 'I want to learn']} value={tab} set={setTab} />
      {mine.length ? (
        <div className="card-grid">
          {mine.map((s) => (
            <article className="panel content-card" key={s.id}>
              <div className="panel-top">
                <span className={'mini-icon ' + (s.direction === 'teach' ? 'lavender' : 'mint')}>
                  {s.direction === 'teach' ? <GraduationCap size={20} /> : <BookOpen size={20} />}
                </span>
                <Pill>{s.direction === 'teach' ? 'Teaching' : 'Learning'}</Pill>
              </div>
              <h2>{s.name}</h2>
              <p>{s.description || `${s.category} · ${s.proficiency_level}`}</p>
              <small className="muted">
                {s.category} · {s.proficiency_level}
              </small>
              <div className="button-row">
                <button className="btn secondary" onClick={() => launch('skill', { skill: s })}>
                  Edit skill
                </button>
                <button className="text-btn danger" onClick={() => setRemoveId(s.id)}>
                  Remove
                </button>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <Empty
          title="No skills here yet"
          detail="Add a skill so learning partners can find you."
          action={<Add onClick={() => launch('skill')}>Add skill</Add>}
        />
      )}
      {removeId !== null && (
        <Modal title="Remove skill?" close={() => setRemoveId(null)}>
          <ActionForm
            submit="Remove skill"
            onSubmit={async () => {
              await skillsService.removeUserSkill(data.viewer.id, removeId);
              await refresh();
              notify('Skill removed.');
              setRemoveId(null);
            }}
          >
            <p>This skill will no longer appear in your profile or matches.</p>
          </ActionForm>
        </Modal>
      )}
    </>
  );
}

export function Matching({ data, openMatch }: { data: WorkspaceData; openMatch: (m: MatchResult) => void }) {
  const [filter, setFilter] = useState('All matches');
  const list = matches(data).filter((m) => filter === 'All matches' || m.isTwoWay);

  return (
    <>
      <Heading
        title="Smart Matches"
        description="Find a partner who can teach what you want to learn and learn what you can teach."
      />
      <Tabs values={['All matches', 'Two-way matches']} value={filter} set={setFilter} />
      {list.length ? (
        <div className="card-grid">
          {list.map((m) => (
            <article key={m.person.id} className="panel content-card">
              <div className="panel-top">
                <Avatar person={m.person} size={54} />
                <Pill tone={m.isTwoWay ? 'mint' : 'sky'}>
                  {m.score}% match {m.isTwoWay ? '· Two-way' : ''}
                </Pill>
              </div>
              <h2>{m.person.full_name}</h2>
              <p>{m.person.headline || 'SkillSwap member'}</p>
              <div className="match-reason">
                <Sparkles size={18} />
                {m.reason}
              </div>
              <div className="detail-fields">
                <div>
                  <b>Experience</b>
                  <span>{m.teaches.proficiency_level}</span>
                </div>
                <div>
                  <b>Availability</b>
                  <span>{m.person.availability || 'Not listed'}</span>
                </div>
              </div>
              <button className="outline-link" onClick={() => openMatch(m)}>
                View match <ArrowRight size={15} />
              </button>
            </article>
          ))}
        </div>
      ) : (
        <Empty
          title="No matches found"
          detail="Add teaching and learning skills to discover compatible partners."
          action={
            <Link className="btn primary" to="/skills">
              My skills
            </Link>
          }
        />
      )}
    </>
  );
}

export function Exchanges({
  data,
  refresh,
  notify,
  launch,
}: {
  data: WorkspaceData;
  refresh: () => Promise<WorkspaceData | null>;
  notify: Notify;
  launch: Launch;
}) {
  const [tab, setTab] = useState('All requests');
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');

  const filtered = data.exchanges.filter(
    (e) =>
      tab === 'All requests' ||
      (tab === 'Incoming' && e.receiver_id === data.viewer.id) ||
      (tab === 'Sent' && e.sender_id === data.viewer.id) ||
      (tab === 'Accepted' && e.status === 'accepted')
  );

  async function changeStatus(e: ExchangeRequest, nextStatus: 'accepted' | 'rejected' | 'cancelled') {
    setBusyId(e.id);
    setError('');
    try {
      await exchangeService.updateStatus(e, data.viewer.id, data.viewer.full_name, nextStatus);
      await refresh();
      notify(`Exchange ${nextStatus}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update exchange.');
    } finally {
      setBusyId('');
    }
  }

  return (
    <>
      <Heading
        title="Exchange Requests"
        description="Send, review, and follow the progress of your skill swaps."
        action={
          <Link className="btn primary" to="/matches">
            <Sparkles size={17} /> Find a match
          </Link>
        }
      />
      <Tabs values={['All requests', 'Incoming', 'Sent', 'Accepted']} value={tab} set={setTab} />
      {error && <ErrorState error={error} />}
      <div className="list-stack">
        {filtered.map((e) => {
          const incoming = e.receiver_id === data.viewer.id;
          const p = data.profiles.find((pr) => pr.id === (incoming ? e.sender_id : e.receiver_id));
          return (
            <article className="panel content-card" key={e.id}>
              <div className="panel-top">
                <div className="card-person">
                  <Avatar person={p} size={44} />
                  <div>
                    <strong>{p?.full_name || 'SkillSwap member'}</strong>
                    <small>
                      {incoming ? 'Incoming' : 'Sent'} · {formatDate(e.created_at)}
                    </small>
                  </div>
                </div>
                <Pill tone={e.status === 'pending' ? 'amber' : e.status === 'accepted' ? 'mint' : 'sky'}>{e.status}</Pill>
              </div>
              <h2>
                {e.offered_skill_name} <ArrowLeftRight size={17} className="inline-icon" /> {e.wanted_skill_name}
              </h2>
              <p>{e.message || 'No note was included.'}</p>
              <div className="button-row">
                {e.status === 'pending' &&
                  (incoming ? (
                    <>
                      <button disabled={busyId === e.id} className="btn primary" onClick={() => void changeStatus(e, 'accepted')}>
                        Accept
                      </button>
                      <button disabled={busyId === e.id} className="btn secondary" onClick={() => void changeStatus(e, 'rejected')}>
                        Decline
                      </button>
                    </>
                  ) : (
                    <button disabled={busyId === e.id} className="btn secondary" onClick={() => void changeStatus(e, 'cancelled')}>
                      Cancel request
                    </button>
                  ))}
                {e.status === 'accepted' && p && (
                  <>
                    <Link className="btn secondary" to={`/resources?exchange=${encodeURIComponent(e.id)}`}>
                      <BookOpen size={15} /> Learning materials
                    </Link>
                    <Link className="btn secondary" to={'/messages?partner=' + p.id}>
                      Message
                    </Link>
                    <button className="btn primary" onClick={() => launch('session', { person: p })}>
                      Schedule session
                    </button>
                  </>
                )}
              </div>
            </article>
          );
        })}
      </div>
      {!filtered.length && <Empty title="No requests to show" detail="Find a learning partner and propose an exchange." />}
    </>
  );
}

export function Messages({ data }: { data: WorkspaceData }) {
  const [params, setParams] = useSearchParams();
  const partnerParam = params.get('partner') || undefined;
  const { conversations, activeConversationId, setActiveConversationId, messages, loading, error, reload, reloadConversations, onlineUserIds } =
    useMessages(data.profiles, partnerParam);

  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [sendError, setSendError] = useState('');
  const [attachment, setAttachment] = useState<File | null>(null);
  const [chatSearch, setChatSearch] = useState('');
  const [chatMenuOpen, setChatMenuOpen] = useState(false);
  const [chatActionBusy, setChatActionBusy] = useState(false);
  const [chatNotice, setChatNotice] = useState('');

  const activeConv = conversations.find((c) => c.conversationId === activeConversationId);
  const activePartner = activeConv?.partner ?? data.profiles.find((p) => p.id === partnerParam);
  const visibleConversations = conversations.filter((conversation) => {
    const query = chatSearch.trim().toLocaleLowerCase();
    return !query || conversation.partner.full_name.toLocaleLowerCase().includes(query) ||
      conversation.lastMessage?.content.toLocaleLowerCase().includes(query);
  });

  async function removeMessage(message: Message) {
    if (!window.confirm('Delete this message for everyone in the conversation?')) return;
    setChatActionBusy(true);
    setSendError('');
    try {
      await messagingService.deleteMessage(message, data.viewer.id);
      await Promise.all([reload(), reloadConversations()]);
    } catch (cause) {
      setSendError(cause instanceof Error ? cause.message : 'Unable to delete message.');
    } finally {
      setChatActionBusy(false);
    }
  }

  async function clearChat() {
    if (!activeConversationId || !window.confirm('Clear this chat history for you? The other person will still see their messages.')) return;
    setChatActionBusy(true);
    setSendError('');
    try {
      await messagingService.clearConversationForMe(activeConversationId, data.viewer.id);
      await Promise.all([reload(), reloadConversations()]);
      setChatNotice('Chat history cleared for you.');
      setChatMenuOpen(false);
    } catch (cause) {
      setSendError(cause instanceof Error ? cause.message : 'Unable to clear chat history.');
    } finally {
      setChatActionBusy(false);
    }
  }

  async function deleteChatFromHistory() {
    if (!activeConversationId || !window.confirm('Remove this conversation from your chat history? New messages will bring it back.')) return;
    setChatActionBusy(true);
    setSendError('');
    try {
      await messagingService.hideConversationForMe(activeConversationId, data.viewer.id);
      setActiveConversationId('');
      setParams({});
      await reloadConversations();
      setChatNotice('Conversation removed from your history.');
      setChatMenuOpen(false);
    } catch (cause) {
      setSendError(cause instanceof Error ? cause.message : 'Unable to remove conversation.');
    } finally {
      setChatActionBusy(false);
    }
  }

  async function send(e: FormEvent) {
    e.preventDefault();
    if ((!draft.trim() && !attachment) || busy || !activePartner) return;
    setBusy(true);
    setSendError('');
    try {
      const convId =
        activeConversationId || (await messagingService.getOrCreateDirectConversation(activePartner.id));
      await messagingService.sendMessage(convId, data.viewer.id, data.viewer.full_name, activePartner.id, draft, attachment ?? undefined);
      setDraft('');
      setAttachment(null);
      setActiveConversationId(convId);
      await Promise.all([reload(), reloadConversations()]);
    } catch (err) {
      setSendError(err instanceof Error ? err.message : 'Unable to send message.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Heading title="Messages" description="Your conversations and chat history with learning partners." />
      {loading ? (
        <Loading label="Loading conversations…" />
      ) : error ? (
        <ErrorState error={error} retry={() => void reloadConversations()} />
      ) : (
        <div className="panel messenger">
          <div className="threads">
            <div className="threads-heading"><h2>Chats</h2><span>{conversations.length}</span></div>
            <label className="threads-search"><Search size={15} /><input value={chatSearch} onChange={(event) => setChatSearch(event.target.value)} placeholder="Search chats" aria-label="Search chats" /></label>
            {visibleConversations.map((c) => (
              <button
                key={c.conversationId}
                className={activeConversationId === c.conversationId ? 'selected' : ''}
                onClick={() => {
                  setActiveConversationId(c.conversationId);
                  setParams({ partner: c.partner.id });
                  setDraft('');
                  setSendError('');
                  setChatNotice('');
                  setChatMenuOpen(false);
                }}
              >
                <Avatar person={c.partner} />
                <span>
                  <strong>
                    {c.partner.full_name}
                    {c.unreadCount > 0 ? ` (${c.unreadCount})` : ''}
                  </strong>
                  <small>{c.lastMessage ? c.lastMessage.content.slice(0, 36) : 'Start chatting'}</small>
                </span>
              </button>
            ))}
            {!conversations.length && <p className="muted">No conversations yet.</p>}
            {conversations.length > 0 && !visibleConversations.length && <p className="muted">No chats match your search.</p>}
            <Link className="text-btn" to="/explore">
              Find a partner <ArrowRight size={15} />
            </Link>
          </div>

          {activePartner ? (
            <div className="chat">
              <div className="chat-top">
                <Avatar person={activePartner} />
                <div>
                  <strong>{activePartner.full_name}</strong>
                  <small className="chat-presence"><i className={onlineUserIds.includes(activePartner.id) ? 'online' : ''} />{onlineUserIds.includes(activePartner.id) ? 'Online now' : <><LockKeyhole size={12} /> Private conversation</>}</small>
                </div>
                {activeConv && <div className="chat-menu-wrap">
                  <button type="button" className="icon-btn chat-menu-trigger" aria-label="Chat options" aria-expanded={chatMenuOpen} onClick={() => setChatMenuOpen((open) => !open)}><Ellipsis size={18} /></button>
                  {chatMenuOpen && <div className="chat-menu">
                    <button type="button" disabled={chatActionBusy} onClick={() => void clearChat()}><Trash2 size={14} /> Clear chat history</button>
                    <button type="button" className="chat-menu-danger" disabled={chatActionBusy} onClick={() => void deleteChatFromHistory()}><X size={14} /> Remove from chat history</button>
                  </div>}
                </div>}
              </div>
              <div className="chat-history">
                {messages.length ? (
                  messages.map((m) => (
                    <div className={'message-line ' + (m.sender_id === data.viewer.id ? 'own' : '')} key={m.id}>
                      <div className={'bubble ' + (m.sender_id === data.viewer.id ? 'own' : '')}>
                        {m.content && <p>{m.content}</p>}
                        {m.attachment_path && <MessageAttachment message={m} />}
                        <small style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          {formatDate(m.created_at, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
                          {m.sender_id === data.viewer.id && <CheckCheck size={13} aria-label={m.is_read ? 'Read' : 'Sent'} style={{ opacity: m.is_read ? 1 : 0.45 }} />}
                        </small>
                      </div>
                      {m.sender_id === data.viewer.id && <button type="button" className="message-delete-btn" aria-label="Delete message for everyone" disabled={chatActionBusy} onClick={() => void removeMessage(m)}><Trash2 size={14} /></button>}
                    </div>
                  ))
                ) : (
                  <Empty title="Start the conversation" detail="Introduce yourself or share a goal for your exchange." />
                )}
              </div>
              {chatNotice && <div className="chat-notice" role="status">{chatNotice}</div>}
              {sendError && <ErrorState error={sendError} />}
              <form className="send-box" onSubmit={send}>
                <label className="btn secondary attach-file-btn" title="Attach a PDF or image">
                  <Paperclip size={16} />
                  <input type="file" accept="application/pdf,image/png,image/jpeg,image/webp" onChange={(event) => setAttachment(event.target.files?.[0] ?? null)} />
                </label>
                <input
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  aria-label="Message"
                  placeholder="Write a message…"
                  maxLength={2500}
                />
                <button className="btn primary" aria-label="Send message" disabled={busy || (!draft.trim() && !attachment)}>
                  <Send size={17} />
                </button>
              </form>
              {attachment && <div className="attachment-draft"><Paperclip size={14} /><span>{attachment.name} · {formatFileSize(attachment.size)}</span><button className="icon-btn" aria-label="Remove attachment" onClick={() => setAttachment(null)}><X size={14} /></button></div>}
            </div>
          ) : (
            <Empty title="Choose a conversation" detail="Use Explore Skills or Smart Matches to find someone to message." />
          )}
        </div>
      )}
    </>
  );
}

function MessageAttachment({ message }: { message: Message }) {
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    if (!message.attachment_path) return;
    messagingService.createAttachmentUrl(message.attachment_path).then((next) => {
      if (active) setUrl(next);
    }).catch(() => {
      if (active) setError('Attachment unavailable');
    });
    return () => { active = false; };
  }, [message.attachment_path]);
  if (error) return <small>{error}</small>;
  return url ? <a className="message-attachment" href={url} target="_blank" rel="noreferrer" download={message.attachment_name ?? undefined}><FileText size={15} /><span>{message.attachment_name || 'Shared file'}<small>{message.attachment_size ? formatFileSize(message.attachment_size) : 'Open attachment'}</small></span><ExternalLink size={13} /></a> : <span className="message-attachment-loading">Preparing attachment…</span>;
}

const dayKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function Schedule({ data, launch }: { data: WorkspaceData; launch: Launch }) {
  const [month, setMonth] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [selected, setSelected] = useState('');
  const [meetingTab, setMeetingTab] = useState('Upcoming');
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    const firstCheck = window.setTimeout(() => setNow(Date.now()), 0);
    const minuteCheck = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => { window.clearTimeout(firstCheck); window.clearInterval(minuteCheck); };
  }, []);

  const starts = (month.getDay() + 6) % 7;
  const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cellCount = Math.ceil((starts + count) / 7) * 7;
  const meetings = data.sessions.filter((session) => {
    const futureScheduled = session.status === 'scheduled' && now !== null && new Date(session.starts_at).getTime() >= now;
    const inTab = meetingTab === 'Upcoming' ? futureScheduled : session.status !== 'scheduled' || (now !== null && !futureScheduled);
    return inTab && (!selected || dayKey(new Date(session.starts_at)) === selected);
  });

  function step(n: number) {
    setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1));
    setSelected('');
  }

  return (
    <>
      <Heading
        title="Meetings"
        description="Manage upcoming learning sessions and review completed meetings."
        action={<div className="schedule-heading-actions"><button className="btn secondary" onClick={() => launch('start-now')}><Video size={15} /> Start Now</button><Add onClick={() => launch('session', { date: selected })}>Schedule session</Add></div>}
      />
      <div className="page-columns">
        <section className="panel content-card">
          <div className="panel-top">
            <h2>{formatDate(month.toISOString(), { month: 'long', year: 'numeric' })}</h2>
            <div className="button-row compact">
              <button className="icon-btn" onClick={() => step(-1)} aria-label="Previous month">
                <ChevronLeft size={19} />
              </button>
              <button className="icon-btn" onClick={() => step(1)} aria-label="Next month">
                <ChevronRight size={19} />
              </button>
            </div>
          </div>
          <div className="calendar">
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
              <div className="weekday" key={d}>
                {d}
              </div>
            ))}
            {Array.from({ length: cellCount }, (_, i) => {
              const d = new Date(month.getFullYear(), month.getMonth(), i - starts + 1);
              const key = dayKey(d);
              const daySessions = data.sessions.filter((s) => s.status === 'scheduled' && dayKey(new Date(s.starts_at)) === key);
              return (
                <button
                  key={key}
                  className={
                    (d.getMonth() === month.getMonth() ? '' : 'other ') +
                    (selected === key ? 'selected ' : '') +
                    (key === dayKey(new Date()) ? 'today' : '')
                  }
                  onClick={() => setSelected(selected === key ? '' : key)}
                  aria-pressed={selected === key}
                  aria-label={
                    formatDate(d.toISOString(), { month: 'long', day: 'numeric', year: 'numeric' }) +
                    (daySessions.length ? `, ${daySessions.length} sessions` : '')
                  }
                >
                  <span>{d.getDate()}</span>
                  {daySessions.length > 0 && (
                    <small>
                      {daySessions.length} {daySessions.length === 1 ? 'session' : 'sessions'}
                    </small>
                  )}
                </button>
              );
            })}
          </div>
        </section>

        <section className="panel content-card">
          <div className="panel-top"><h2>{selected ? formatDate(selected + 'T12:00:00', { month: 'long', day: 'numeric' }) : 'Your meetings'}</h2><Pill tone="neutral">{meetings.length}</Pill></div>
          <Tabs values={['Upcoming', 'History']} value={meetingTab} set={setMeetingTab} />
          {meetings.length ? meetings.map((session) => <SessionRow key={session.id} data={data} session={session} />) : <Empty title={meetingTab === 'Upcoming' ? 'No upcoming meetings' : 'No meeting history'} detail={meetingTab === 'Upcoming' ? 'Schedule a learning session to see it here.' : 'Completed and cancelled sessions appear here.'} />}
          <Link className="outline-link" to="/profile">
            Edit my availability <ArrowRight size={15} />
          </Link>
        </section>
      </div>
    </>
  );
}

function SessionDetail({
  session,
  data,
  refresh,
  notify,
}: {
  session: Session;
  data: WorkspaceData;
  refresh: () => Promise<WorkspaceData | null>;
  notify: Notify;
}) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [rescheduling, setRescheduling] = useState(false);
  const [rating, setRating] = useState(5);

  const partnerId = session.host_id === data.viewer.id ? session.partner_id : session.host_id;
  const existingReview = data.reviews.find((r) => r.session_id === session.id && r.reviewer_id === data.viewer.id);

  async function updateStatus(value: 'completed' | 'cancelled') {
    setBusy(true);
    setError('');
    try {
      if (value === 'completed') await sessionService.confirmCompletion(session.id);
      else await sessionService.updateSession(session, data.viewer.id, data.viewer.full_name, { status: value });
      await refresh();
      notify(value === 'completed' ? 'Your completion was recorded. Both participants must confirm to finish the session.' : `Session ${value}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update session.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel content-card">
      <div className="panel-top">
        <div>
          <h2>{session.title}</h2>
          <p>
            {formatDate(session.starts_at, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })} ·{' '}
            {session.duration_minutes} minutes · {nameOf(data, partnerId)}
          </p>
        </div>
        <Pill tone={session.status === 'completed' ? 'mint' : session.status === 'cancelled' ? 'amber' : 'sky'}>
          {session.status}
        </Pill>
      </div>

      {session.meeting_room_id && (
        <div className="button-row">
          <Link className="btn primary" to={`/meeting/${session.id}`}><Video size={16} /> Open meeting</Link>
        </div>
      )}

      <ActionForm
        submit="Save session notes"
        onSubmit={async (fd) => {
          await sessionService.updateSession(session, data.viewer.id, data.viewer.full_name, {
            notes: String(fd.get('notes') ?? ''),
            resources: String(fd.get('resources') ?? ''),
            meetUrl: String(fd.get('meet_url') ?? ''),
          });
          await refresh();
          notify('Session notes saved.');
        }}
      >
        <label>
          Shared notes
          <textarea
            name="notes"
            defaultValue={session.notes}
            rows={4}
            maxLength={8000}
            placeholder="Record what you covered and what to practice next."
          />
        </label>
        <label>
          Resources
          <textarea
            name="resources"
            defaultValue={session.resources}
            rows={2}
            maxLength={4000}
            placeholder="Add links or practice prompts."
          />
        </label>
        {session.resources && (
          <div className="linked-text">
            <LinkedText text={session.resources} />
          </div>
        )}
        <label>
          Meeting link
          <input name="meet_url" type="url" defaultValue={session.meet_url} placeholder="https://" />
        </label>
      </ActionForm>

      {error && <ErrorState error={error} />}

        {(session.status === 'scheduled' || (session.status === 'host_completed' && session.partner_id === data.viewer.id) || (session.status === 'partner_completed' && session.host_id === data.viewer.id)) && (
        <div className="button-row" style={{ marginTop: 12 }}>
          <button className="btn secondary" disabled={busy} onClick={() => void updateStatus('completed')}>
            <Check size={16} /> Mark complete
          </button>
          <button className="btn secondary" disabled={busy} onClick={() => setRescheduling((v) => !v)}>
            <CalendarDays size={16} /> Reschedule
          </button>
          <button className="text-btn danger" disabled={busy} onClick={() => void updateStatus('cancelled')}>
            Cancel session
          </button>
        </div>
      )}

      {rescheduling && session.status === 'scheduled' && (
        <div style={{ marginTop: 16, paddingTop: 16, borderTop: '1px solid #e2e8f0' }}>
          <h3>Reschedule session</h3>
          <ActionForm
            submit="Confirm new time"
            onSubmit={async (fd) => {
              await sessionService.updateSession(session, data.viewer.id, data.viewer.full_name, {
                startsAt: new Date(String(fd.get('starts_at'))).toISOString(),
                durationMinutes: Number(fd.get('duration')),
              });
              await refresh();
              setRescheduling(false);
              notify('Session rescheduled.');
            }}
          >
            <div className="form-grid">
              <label>
                New date & time
                <input type="datetime-local" name="starts_at" required />
              </label>
              <label>
                Duration
                <select name="duration" defaultValue={String(session.duration_minutes)}>
                  {[30, 45, 60, 90, 120].map((n) => (
                    <option key={n} value={n}>
                      {n} minutes
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </ActionForm>
        </div>
      )}

      {session.status === 'completed' && (
        <div style={{ marginTop: 18, paddingTop: 16, borderTop: '1px solid #e2e8f0' }}>
          <h3>Session review</h3>
          {existingReview ? (
            <div style={{ padding: '12px 14px', borderRadius: 12, background: '#f8fafc', border: '1px solid #e2e8f0' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <Star
                    key={n}
                    size={16}
                    fill={n <= existingReview.rating ? '#f59e0b' : 'none'}
                    color={n <= existingReview.rating ? '#f59e0b' : '#cbd5e1'}
                  />
                ))}
                <small className="muted">Submitted {formatDate(existingReview.created_at)}</small>
              </div>
              <p style={{ margin: 0 }}>{existingReview.comment || 'No written comment.'}</p>
            </div>
          ) : (
            <ActionForm
              submit="Submit review"
              onSubmit={async (fd) => {
                await reviewService.submitReview(data.viewer.id, data.viewer.full_name, {
                  revieweeId: partnerId,
                  sessionId: session.id,
                  exchangeRequestId: session.exchange_request_id,
                  rating,
                  comment: String(fd.get('comment') ?? ''),
                });
                await refresh();
                notify('Review submitted!');
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span>Rating:</span>
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-label={`${n} star`}
                    onClick={() => setRating(n)}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 2 }}
                  >
                    <Star size={20} fill={n <= rating ? '#f59e0b' : 'none'} color={n <= rating ? '#f59e0b' : '#94a3b8'} />
                  </button>
                ))}
              </div>
              <label>
                Feedback
                <textarea name="comment" rows={3} maxLength={1500} placeholder="How was your session with this partner?" />
              </label>
            </ActionForm>
          )}
        </div>
      )}
    </section>
  );
}

export function Learning({
  data,
  refresh,
  notify,
  launch,
}: {
  data: WorkspaceData;
  refresh: () => Promise<WorkspaceData | null>;
  notify: Notify;
  launch: Launch;
}) {
  const [params, setParams] = useSearchParams();
  const [filter, setFilter] = useState('All sessions');
  const list = data.sessions.filter((session) => filter === 'All sessions' || session.status === (filter === 'Upcoming' ? 'scheduled' : filter === 'Completed' ? 'completed' : 'cancelled'));
  const selected = data.sessions.find((session) => session.id === params.get('session')) || list[0];

  return (
    <>
      <Heading
        title="Learning Room"
        description="Prepare for sessions, reschedule, share resources, and leave reviews."
        action={<Add onClick={() => launch('session')}>Schedule session</Add>}
      />
      <Tabs
        values={['All sessions', 'Upcoming', 'Completed']}
        value={filter}
        set={(v) => {
          setFilter(v);
          setParams({});
        }}
      />
      <div className="page-columns room-columns">
        <section className="panel content-card">
          <h2>Your sessions</h2>
          {list.length ? (
            list.map((s) => (
              <button
                key={s.id}
                className={'room-row ' + (selected?.id === s.id ? 'selected' : '')}
                onClick={() => setParams({ session: s.id })}
              >
                <CalendarDays size={18} />
                <span>
                  <strong>{s.title}</strong>
                  <small>
                    {formatDate(s.starts_at)} · {s.status}
                  </small>
                </span>
                <ChevronRight size={16} />
              </button>
            ))
          ) : (
            <Empty title="No sessions yet" />
          )}
        </section>
        {selected ? (
          <SessionDetail key={selected.id} session={selected} data={data} refresh={refresh} notify={notify} />
        ) : (
          <section className="panel">
            <Empty title="No session selected" detail="Book a session to see its details here." />
          </section>
        )}
      </div>
    </>
  );
}

export function LearningRoomPage({ data, refresh, notify, launch }: { data: WorkspaceData; refresh: () => Promise<WorkspaceData | null>; notify: Notify; launch: Launch }) {
  const [params, setParams] = useSearchParams();
  const selectedSession = data.sessions.find((session) => session.id === params.get('session')) || data.sessions[0];

  const sessionsContent = selectedSession ? (
    <div className="page-columns room-columns">
      <section className="panel content-card">
        <h2>Your sessions</h2>
        {data.sessions.map((s) => (
          <button
            key={s.id}
            className={'room-row ' + (selectedSession.id === s.id ? 'selected' : '')}
            onClick={() => setParams({ ...Object.fromEntries(params.entries()), session: s.id, tab: 'sessions' })}
          >
            <CalendarDays size={18} />
            <span>
              <strong>{s.title}</strong>
              <small>
                {formatDate(s.starts_at)} · {s.status.replace('_', ' ')}
              </small>
            </span>
            <ChevronRight size={16} />
          </button>
        ))}
      </section>
      <SessionDetail key={selectedSession.id} session={selectedSession} data={data} refresh={refresh} notify={notify} />
    </div>
  ) : (
    <section className="panel">
      <Empty
        title="No live sessions scheduled yet"
        detail="You can continue learning using recorded classes, playlists, PDF notes, and images in this room."
        action={<button className="btn primary" onClick={() => launch('session')}>Schedule a session</button>}
      />
    </section>
  );

  return (
    <LearningRoomLMS
      data={data}
      refresh={refresh}
      notify={notify}
      headerAction={<button className="btn secondary" onClick={() => launch('session')}><CalendarDays size={14} /> Schedule</button>}
      sessionsContent={sessionsContent}
    />
  );
}

export function WalletPage({ data }: { data: WorkspaceData }) {
  const completed = data.sessions.filter((s) => s.status === 'completed');
  const earned = completed.filter((s) => s.host_id === data.viewer.id).length;
  const spent = completed.filter((s) => s.partner_id === data.viewer.id).length;

  return (
    <>
      <Heading title="Skill Wallet" description="Track credits earned by hosting sessions and used when learning." />
      <div className="card-grid wallet-grid">
        {[
          { name: 'Credit balance', value: earned - spent, icon: WalletIcon },
          { name: 'Credits earned', value: earned, icon: ArrowDownLeft },
          { name: 'Learning credits used', value: spent, icon: ArrowUpRight },
        ].map(({ name, value, icon: Icon }) => (
          <section key={name} className="panel content-card">
            <span className="mini-icon mint">
              <Icon size={20} />
            </span>
            <h2>{name}</h2>
            <div className="stat-value">
              {value} <small>credits</small>
            </div>
          </section>
        ))}
      </div>
      <section className="panel content-card">
        <h2>Session credit history</h2>
        {completed.length ? (
          completed.map((s) => {
            const isHost = s.host_id === data.viewer.id;
            return (
              <div className="activity-row" key={s.id}>
                <span className="mini-icon mint">
                  <Coins size={16} />
                </span>
                <div>
                  <strong>{s.title}</strong>
                  <small>
                    {isHost ? 'Hosted session' : 'Attended session'} · {formatDate(s.starts_at)}
                  </small>
                </div>
                <Pill tone={isHost ? 'mint' : 'amber'}>{isHost ? '+1' : '-1'} credit</Pill>
              </div>
            );
          })
        ) : (
          <Empty title="No transactions yet" detail="Credits update when exchange sessions are completed." />
        )}
      </section>
    </>
  );
}

export function Community({ data }: { data: WorkspaceData }) {
  const members = data.profiles.filter((p) => p.id !== data.viewer.id);
  return (
    <>
      <Heading title="Community" description="Connect with active SkillSwap members across categories." />
      {members.length ? (
        <div className="card-grid">
          {members.map((p) => {
            const skills = data.userSkills.filter((s) => s.user_id === p.id);
            const rating = data.ratingsByUser[p.id];
            return (
              <article key={p.id} className="panel content-card">
                <div className="card-person">
                  <Avatar person={p} size={46} />
                  <div>
                    <strong>{p.full_name}</strong>
                    <small>{p.headline || 'SkillSwap member'}</small>
                  </div>
                </div>
                <p>{p.bio || 'Ready to exchange skills and collaborate.'}</p>
                <small className="muted">
                  Teaches: {skills.filter((s) => s.direction === 'teach').map((s) => s.name).join(', ') || '—'}
                </small>
                {rating && rating.reviewCount > 0 && (
                  <div style={{ marginTop: 8 }}>
                    <Pill tone="amber">
                      ★ {rating.averageRating} ({rating.reviewCount})
                    </Pill>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      ) : (
        <Empty title="No other members yet" detail="Invite peers to join SkillSwap and start exchanging skills." />
      )}
    </>
  );
}

export function Achievements({ data }: { data: WorkspaceData }) {
  const completedCount = data.stats.completedSessions;
  const points = Math.round((data.stats.learningHours + data.stats.teachingHours) * 10) + completedCount * 20;
  const badges = [
    { title: 'First Steps', detail: 'Add your first skill to your profile.', active: data.userSkills.some((s) => s.user_id === data.viewer.id), icon: Star },
    { title: 'Knowledge Sharer', detail: 'Complete your first teaching session.', active: data.stats.teachingHours > 0, icon: GraduationCap },
    { title: 'Active Swapper', detail: 'Accept or complete a skill exchange.', active: data.stats.activeExchanges > 0, icon: Flame },
    { title: 'Skill Champion', detail: 'Earn at least 200 XP from completed sessions.', active: points >= 200, icon: Trophy },
  ];

  return (
    <>
      <Heading title="Achievements" description="Celebrate your progress across completed exchanges and sessions." />
      <div className="card-grid wallet-grid">
        <div className="panel content-card">
          <span className="mini-icon lavender">
            <Sparkles size={20} />
          </span>
          <h2>Experience points</h2>
          <div className="stat-value">
            {points} <small>XP</small>
          </div>
        </div>
        <div className="panel content-card">
          <span className="mini-icon amber">
            <Flame size={20} />
          </span>
          <h2>Completed sessions</h2>
          <div className="stat-value">
            {completedCount} <small>sessions</small>
          </div>
        </div>
        <div className="panel content-card">
          <span className="mini-icon mint">
            <Trophy size={20} />
          </span>
          <h2>Badges earned</h2>
          <div className="stat-value">
            {badges.filter((b) => b.active).length} <small>/ {badges.length}</small>
          </div>
        </div>
      </div>
      <section className="panel content-card">
        <h2>Badge collection</h2>
        {badges.map(({ title, detail, active, icon: Icon }) => (
          <div key={title} className="activity-row">
            <span className={'mini-icon ' + (active ? 'mint' : 'neutral')}>
              <Icon size={17} />
            </span>
            <div>
              <strong>{title}</strong>
              <small>{detail}</small>
            </div>
            <Pill tone={active ? 'mint' : 'neutral'}>{active ? 'Earned' : 'Locked'}</Pill>
          </div>
        ))}
      </section>
    </>
  );
}

export function ProfilePage({
  data,
  refresh,
  notify,
  onboard = false,
}: {
  data: WorkspaceData;
  refresh: () => Promise<WorkspaceData | null>;
  notify: Notify;
  onboard?: boolean;
}) {
  const p = data.viewer;
  const navigate = useNavigate();
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');

  const myRating = data.ratingsByUser[p.id];
  const myReviews = data.reviews.filter((r) => r.reviewee_id === p.id);
  const myTeachingSkills = data.userSkills.filter((skill) => skill.user_id === p.id && skill.direction === 'teach');
  const myLearningSkills = data.userSkills.filter((skill) => skill.user_id === p.id && skill.direction === 'learn');

  async function handleAvatarChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setUploadError('');
    try {
      await profileService.uploadAvatar(p.id, file);
      await refresh();
      notify('Profile picture updated.');
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Unable to upload avatar.');
    } finally {
      setUploading(false);
    }
  }

  return (
    <>
      <Heading
        title={onboard ? 'Set up your profile' : 'My Profile'}
        description="Introduce yourself and help others find the right exchange with you."
      />
      <div className="page-columns room-columns">
        <section className="panel content-card profile-summary">
          <Avatar person={p} size={86} />
          <h2>{p.full_name}</h2>
          <p>{p.headline || 'SkillSwap member'}</p>
          <Pill>{completion(p)}% complete</Pill>
          {myRating && myRating.reviewCount > 0 && (
            <p style={{ display: 'inline-flex', alignItems: 'center', gap: 5, marginTop: 8 }}>
              <Star size={15} fill="#f59e0b" color="#f59e0b" />
              <strong>{myRating.averageRating}</strong> ({myRating.reviewCount} reviews)
            </p>
          )}
          {p.location && <p>{p.location}</p>}

          <label className="btn secondary" style={{ marginTop: 12, cursor: 'pointer' }}>
            <Upload size={15} /> {uploading ? 'Uploading…' : 'Upload photo'}
            <input type="file" accept="image/*" onChange={handleAvatarChange} disabled={uploading} style={{ display: 'none' }} />
          </label>
          {uploadError && <ErrorState error={uploadError} />}
        </section>

        <section className="panel content-card">
          <h2>Personal details</h2>
          <ActionForm
            submit={onboard ? 'Finish onboarding' : 'Save profile'}
            onSubmit={async (fd) => {
              await profileService.updateProfile(p.id, {
                full_name: String(fd.get('full_name') ?? ''),
                location: String(fd.get('location') ?? ''),
                headline: String(fd.get('headline') ?? ''),
                bio: String(fd.get('bio') ?? ''),
                education: String(fd.get('education') ?? ''),
                languages: String(fd.get('languages') ?? ''),
                interests: String(fd.get('interests') ?? ''),
                availability: String(fd.get('availability') ?? ''),
                onboarded: true,
              });
              await refresh();
              notify('Profile saved.');
              if (onboard) navigate('/skills');
            }}
          >
            <div className="form-grid">
              <label>
                Full name
                <input name="full_name" required maxLength={60} defaultValue={p.full_name} />
              </label>
              <label>
                Location
                <input name="location" maxLength={100} defaultValue={p.location} />
              </label>
            </div>
            <label>
              Headline
              <input name="headline" maxLength={100} defaultValue={p.headline} />
            </label>
            <label>
              About you
              <textarea name="bio" rows={4} maxLength={1500} defaultValue={p.bio} />
            </label>
            <div className="form-grid">
              <label>
                Education
                <input name="education" maxLength={180} defaultValue={p.education} />
              </label>
              <label>
                Languages
                <input name="languages" maxLength={160} defaultValue={p.languages} placeholder="English, Hindi" />
              </label>
            </div>
            <label>
              Interests
              <input name="interests" maxLength={240} defaultValue={p.interests} />
            </label>
            <label>
              Available days
              <input
                name="availability"
                maxLength={300}
                defaultValue={p.availability}
                placeholder="Tuesday, Thursday, Saturday"
              />
              <small>Separate days with commas so matches can compare availability.</small>
            </label>
          </ActionForm>
        </section>
      </div>

      <section className="panel content-card profile-skills-panel">
        <div className="panel-top"><div><h2>Skills and interests</h2><p>What you can share and what you hope to learn.</p></div><button className="btn secondary" onClick={() => navigate('/skills')}>Manage skills</button></div>
        <div className="profile-skill-columns">
          <div><h3>Skills I can teach</h3>{myTeachingSkills.length ? <div className="skill-chip-list">{myTeachingSkills.map((skill) => <span key={skill.id}>{skill.name} · {skill.proficiency_level}</span>)}</div> : <p className="muted">No teaching skills added yet.</p>}</div>
          <div><h3>Skills I want to learn</h3>{myLearningSkills.length ? <div className="skill-chip-list">{myLearningSkills.map((skill) => <span key={skill.id}>{skill.name} · {skill.proficiency_level}</span>)}</div> : <p className="muted">No learning interests added yet.</p>}</div>
        </div>
      </section>

      {myReviews.length > 0 && (
        <section className="panel content-card" style={{ marginTop: 20 }}>
          <h2>Reviews received</h2>
          {myReviews.map((r) => (
            <div key={r.id} className="activity-row">
              <Avatar person={data.profiles.find((pr) => pr.id === r.reviewer_id)} />
              <div>
                <strong>
                  {nameOf(data, r.reviewer_id)} · ★ {r.rating}/5
                </strong>
                <small>{r.comment || 'No comment left.'}</small>
              </div>
              <small>{formatDate(r.created_at)}</small>
            </div>
          ))}
        </section>
      )}
    </>
  );
}

export function SettingsPage({
  data,
  launch,
  notify,
}: {
  data: WorkspaceData;
  launch: Launch;
  notify: Notify;
}) {
  const [desktopNotifications, setDesktopNotifications] = useState(() => localStorage.getItem('skillswap-desktop-notifications') === 'true');
  const [preferenceError, setPreferenceError] = useState('');

  async function updateDesktopNotifications(enabled: boolean) {
    setPreferenceError('');
    if (enabled) {
      if (!('Notification' in window)) {
        setPreferenceError('This browser does not support desktop notifications.');
        return;
      }
      const permission = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
      if (permission !== 'granted') {
        setPreferenceError('Allow notifications in your browser to enable desktop alerts.');
        return;
      }
    }
    setDesktopNotifications(enabled);
    localStorage.setItem('skillswap-desktop-notifications', String(enabled));
    notify(enabled ? 'Desktop notifications enabled.' : 'Desktop notifications disabled.');
  }

  return (
    <>
      <Heading title="Settings" description="Manage your profile, notifications, privacy, and account access." />
      <section className="panel content-card settings-card">
        <div className="panel-top">
          <div>
            <h2>Account access</h2>
            <p>{data.viewer.email}</p>
          </div>
          <Pill>Signed in</Pill>
        </div>
        <div className="button-row">
          <Link to="/profile" className="btn secondary">
            Edit profile
          </Link>
          <button className="btn primary" onClick={() => launch('signout')}>
            Sign out
          </button>
        </div>
      </section>

      <section className="panel content-card settings-card">
        <div className="settings-section-heading"><span className="settings-section-icon"><Bell size={17} /></span><div><h2>Notification preferences</h2><p>In-app notifications stay on. Desktop alerts appear while SkillSwap is open.</p></div></div>
        <label className="settings-toggle"><span><strong>Desktop notifications</strong><small>Show a browser notification when an update arrives.</small></span><input type="checkbox" checked={desktopNotifications} onChange={(event) => void updateDesktopNotifications(event.target.checked)} /></label>
        {preferenceError && <ErrorState error={preferenceError} />}
        <p className="settings-local-note">Saved in this browser. Email notification preferences are not available.</p>
      </section>

      <section className="panel content-card settings-card">
        <div className="settings-section-heading"><span className="settings-section-icon"><Shield size={17} /></span><div><h2>Privacy</h2><p>Review what other members can see on your profile.</p></div></div>
        <div className="privacy-summary"><span><strong>Profile information</strong><small>Your name, headline, skills, interests, languages, and availability appear on your member profile.</small></span><Link className="btn secondary" to="/profile">Review profile</Link></div>
        <p className="settings-local-note">Session notes and private uploads are visible to participants in the session.</p>
      </section>

      <section className="panel content-card settings-card">
        <h2>Change password</h2>
        <ActionForm
          submit="Update password"
          onSubmit={async (fd) => {
            const password = String(fd.get('password'));
            const confirm = String(fd.get('confirm'));
            if (password !== confirm) throw new Error('The passwords don’t match.');
            await authService.updatePassword(password);
            notify('Password updated.');
          }}
        >
          <label>
            New password
            <input name="password" minLength={8} required type="password" autoComplete="new-password" />
          </label>
          <label>
            Confirm password
            <input name="confirm" minLength={8} required type="password" autoComplete="new-password" />
          </label>
        </ActionForm>
      </section>
    </>
  );
}

export function Admin({ data }: { data: WorkspaceData }) {
  if (data.viewer.role !== 'admin') {
    return (
      <>
        <Heading title="Admin Dashboard" description="Review platform activity." />
        <section className="panel">
          <Empty
            title="Administrator access required"
            detail="This area is only available to approved admins."
            action={
              <Link className="btn secondary" to="/">
                <Shield size={16} /> Return to overview
              </Link>
            }
          />
        </section>
      </>
    );
  }

  return (
    <>
      <Heading title="Admin Dashboard" description="Platform overview." />
      <div className="card-grid wallet-grid">
        {[
          ['Active members', data.profiles.length],
          ['Listed skills', data.userSkills.length],
          ['Completed sessions', data.sessions.filter((s) => s.status === 'completed').length],
          ['Reviews', data.reviews.length],
        ].map(([k, n]) => (
          <section className="panel content-card" key={k}>
            <h2>{k}</h2>
            <div className="stat-value">{n}</div>
          </section>
        ))}
      </div>
    </>
  );
}

export { Loading };
