import { useEffect, useMemo, useState } from 'react';
import { NavLink } from 'react-router-dom';
import {
  Activity as ActivityIcon,
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  ChevronDown,
  Clock3,
  Compass,
  Plus,
  Sparkles,
  Users,
  Video,
} from 'lucide-react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Avatar, Empty, Heading, Pill } from './ui';
import { completion, formatDate, hours, matches } from './model';
import type { MatchResult, Notification, Session, WorkspaceData } from './types/database';

function WeeklyChart({ data }: { data: WorkspaceData }) {
  const [week, setWeek] = useState(0);
  const [mode, setMode] = useState<'area' | 'bar'>('area');

  const chart = useMemo(() => {
    const ref = new Date();
    ref.setUTCHours(12, 0, 0, 0);
    const start = new Date(ref);
    start.setUTCDate(ref.getUTCDate() - ((ref.getUTCDay() + 6) % 7) - 7 * week);

    return Array.from({ length: 7 }, (_, n) => {
      const d = new Date(start);
      d.setUTCDate(d.getUTCDate() + n);
      const key = d.toISOString().slice(0, 10);

      const daySessions = data.sessions.filter(
        (s) => s.status === 'completed' && s.starts_at.slice(0, 10) === key
      );
      const learningMins = daySessions
        .filter((s) => s.partner_id === data.viewer.id)
        .reduce((acc, s) => acc + s.duration_minutes, 0);
      const teachingMins = daySessions
        .filter((s) => s.host_id === data.viewer.id)
        .reduce((acc, s) => acc + s.duration_minutes, 0);

      return {
        day: formatDate(d.toISOString(), { weekday: 'short', timeZone: 'UTC' }),
        date: key,
        Learning: hours(learningMins),
        Teaching: hours(teachingMins),
      };
    });
  }, [data.sessions, data.viewer.id, week]);

  const totalLearn = Number(chart.reduce((v, p) => v + p.Learning, 0).toFixed(1));
  const totalTeach = Number(chart.reduce((v, p) => v + p.Teaching, 0).toFixed(1));
  const totalHrs = Number((totalLearn + totalTeach).toFixed(1));
  const hasWeeklyActivity = chart.some((point) => point.Learning > 0 || point.Teaching > 0);
  const peak = chart.reduce(
    (best, p) => (p.Learning + p.Teaching > best.Learning + best.Teaching ? p : best),
    chart[0]
  );
  const chartMax = Math.max(4, Math.ceil(Math.max(...chart.map((p) => Math.max(p.Teaching, p.Learning))) + 1));

  return (
    <section className="panel chart-panel">
      <div className="panel-top">
        <div>
          <h2>Weekly activity</h2>
          <p>Track your completed learning and teaching sessions.</p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div style={{ display: 'flex', border: '1px solid #e2e8f0', borderRadius: 8, overflow: 'hidden' }}>
            <button
              type="button"
              aria-pressed={mode === 'area'}
              onClick={() => setMode('area')}
              style={{
                padding: '5px 12px',
                fontSize: 12,
                fontWeight: 500,
                border: 'none',
                cursor: 'pointer',
                background: mode === 'area' ? '#252b36' : '#fff',
                color: mode === 'area' ? '#fff' : '#475569',
              }}
            >
              Area
            </button>
            <button
              type="button"
              aria-pressed={mode === 'bar'}
              onClick={() => setMode('bar')}
              style={{
                padding: '5px 12px',
                fontSize: 12,
                fontWeight: 500,
                border: 'none',
                cursor: 'pointer',
                background: mode === 'bar' ? '#252b36' : '#fff',
                color: mode === 'bar' ? '#fff' : '#475569',
              }}
            >
              Bar
            </button>
          </div>
          <label className="select-plain">
            <CalendarDays size={15} />
            <select aria-label="Activity date range" value={week} onChange={(e) => setWeek(Number(e.target.value))}>
              <option value={0}>This week</option>
              <option value={1}>Last week</option>
              <option value={2}>2 weeks ago</option>
            </select>
            <ChevronDown size={14} />
          </label>
        </div>
      </div>

      <div className="weekly-summary-grid">
        <div style={{ padding: '10px 12px', borderRadius: 8, background: '#f5f6f8', border: '1px solid #e4e6e9' }}>
          <small style={{ color: '#64748b', display: 'block', fontSize: 11, fontWeight: 500 }}>Total</small>
          <strong style={{ fontSize: 16, color: '#202124' }}>{totalHrs} hrs</strong>
        </div>
        <div style={{ padding: '10px 12px', borderRadius: 8, background: '#f5f6f8', border: '1px solid #e4e6e9' }}>
          <small style={{ color: '#64748b', display: 'block', fontSize: 11, fontWeight: 500 }}>Learning</small>
          <strong style={{ fontSize: 16, color: '#41454d' }}>{totalLearn} hrs</strong>
        </div>
        <div style={{ padding: '10px 12px', borderRadius: 8, background: '#f5f6f8', border: '1px solid #e4e6e9' }}>
          <small style={{ color: '#475569', display: 'block', fontSize: 11, fontWeight: 500 }}>Teaching</small>
          <strong style={{ fontSize: 16, color: '#41454d' }}>{totalTeach} hrs</strong>
        </div>
        <div style={{ padding: '10px 12px', borderRadius: 8, background: '#f5f6f8', border: '1px solid #e4e6e9' }}>
          <small style={{ color: '#64748b', display: 'block', fontSize: 11, fontWeight: 500 }}>Peak day</small>
          <strong style={{ fontSize: 16, color: '#202124' }}>
            {peak && peak.Learning + peak.Teaching > 0 ? peak.day : '—'}
          </strong>
        </div>
      </div>

      {hasWeeklyActivity ? <>
      <div className="chart-legend">
        <span>
          <i /> Learning
        </span>
        <span>
          <i /> Teaching
        </span>
      </div>
      <div className="chart">
        <ResponsiveContainer width="100%" height="100%">
          {mode === 'area' ? (
            <AreaChart data={chart} margin={{ top: 8, right: 10, left: -23, bottom: 0 }}>
              <defs>
                <linearGradient id="learning-fill" x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0%" stopColor="#64748b" stopOpacity={0.14} />
                  <stop offset="100%" stopColor="#64748b" stopOpacity={0.01} />
                </linearGradient>
                <linearGradient id="teaching-fill" x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0%" stopColor="#9aa6b4" stopOpacity={0.14} />
                  <stop offset="100%" stopColor="#9aa6b4" stopOpacity={0.01} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} strokeDasharray="4 4" stroke="#e2e8f0" />
              <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: '#64748b', fontSize: 11 }} tickMargin={10} />
              <YAxis
                domain={[0, chartMax]}
                tickFormatter={(v) => v + 'h'}
                allowDecimals={false}
                axisLine={false}
                tickLine={false}
                tick={{ fill: '#64748b', fontSize: 11 }}
              />
              <Tooltip
                formatter={(v) => `${v} hrs`}
                labelFormatter={(_label, payload) =>
                  payload?.[0]?.payload?.date
                    ? formatDate(payload[0].payload.date + 'T12:00:00Z', {
                        weekday: 'long',
                        month: 'short',
                        day: 'numeric',
                        timeZone: 'UTC',
                      })
                    : String(_label)
                }
                contentStyle={{ border: '1px solid #e2e8f0', borderRadius: 10, fontSize: 12, boxShadow: '0 4px 12px rgba(15,23,42,0.08)' }}
              />
              <Area type="monotone" dataKey="Learning" stroke="#53677e" strokeWidth={2.1} fill="url(#learning-fill)" activeDot={{ r: 4 }} />
              <Area type="monotone" dataKey="Teaching" stroke="#9aa6b4" strokeWidth={2.1} fill="url(#teaching-fill)" activeDot={{ r: 5 }} />
            </AreaChart>
          ) : (
            <BarChart data={chart} margin={{ top: 8, right: 10, left: -23, bottom: 0 }}>
              <CartesianGrid vertical={false} strokeDasharray="4 4" stroke="#e2e8f0" />
              <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: '#64748b', fontSize: 11 }} tickMargin={10} />
              <YAxis
                domain={[0, chartMax]}
                tickFormatter={(v) => v + 'h'}
                allowDecimals={false}
                axisLine={false}
                tickLine={false}
                tick={{ fill: '#64748b', fontSize: 11 }}
              />
              <Tooltip
                formatter={(v) => `${v} hrs`}
                labelFormatter={(_label, payload) =>
                  payload?.[0]?.payload?.date
                    ? formatDate(payload[0].payload.date + 'T12:00:00Z', {
                        weekday: 'long',
                        month: 'short',
                        day: 'numeric',
                        timeZone: 'UTC',
                      })
                    : String(_label)
                }
                contentStyle={{ border: '1px solid #e2e8f0', borderRadius: 10, fontSize: 12, boxShadow: '0 4px 12px rgba(15,23,42,0.08)' }}
              />
              <Bar dataKey="Learning" fill="#53677e" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Teaching" fill="#9aa6b4" radius={[6, 6, 0, 0]} />
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>
      </> : <div className="weekly-empty"><Empty title="No completed sessions this week" detail="Your learning and teaching hours will appear after a session is completed." /></div>}
    </section>
  );
}

function DashboardAnalytics({ data }: { data: WorkspaceData }) {
  const monthData = useMemo(() => {
    const current = new Date();
    return Array.from({ length: 6 }, (_, index) => {
      const month = new Date(current.getFullYear(), current.getMonth() - 5 + index, 1);
      const sessions = data.sessions.filter((session) => {
        const starts = new Date(session.starts_at);
        return starts.getFullYear() === month.getFullYear() && starts.getMonth() === month.getMonth();
      });
      const completed = sessions.filter((session) => session.status === 'completed');
      return {
        month: month.toLocaleDateString('en-US', { month: 'short' }),
        completed: completed.length,
        scheduled: sessions.filter((session) => session.status === 'scheduled').length,
        learningHours: Number((completed.filter((session) => session.partner_id === data.viewer.id)
          .reduce((total, session) => total + session.duration_minutes, 0) / 60).toFixed(1)),
      };
    });
  }, [data.sessions, data.viewer.id]);

  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    data.userSkills.filter((skill) => skill.user_id === data.viewer.id).forEach((skill) => {
      counts.set(skill.category || 'Other', (counts.get(skill.category || 'Other') ?? 0) + 1);
    });
    return [...counts.entries()].map(([category, count]) => ({ category, count }))
      .sort((a, b) => b.count - a.count).slice(0, 6);
  }, [data.userSkills, data.viewer.id]);

  const requestStats = useMemo(() => {
    const statuses = ['pending', 'accepted', 'rejected', 'cancelled'] as const;
    return statuses.map((status) => ({
      status: status[0].toUpperCase() + status.slice(1),
      count: data.exchanges.filter((exchange) => exchange.status === status).length,
    }));
  }, [data.exchanges]);

  const popularSkills = useMemo(() => {
    const teachers = new Map<string, Set<string>>();
    data.userSkills.filter((skill) => skill.direction === 'teach').forEach((skill) => {
      const name = skill.name.trim();
      if (!name) return;
      const people = teachers.get(name) ?? new Set<string>();
      people.add(skill.user_id);
      teachers.set(name, people);
    });
    return [...teachers.entries()].map(([name, people]) => ({ name, teachers: people.size }))
      .sort((a, b) => b.teachers - a.teachers || a.name.localeCompare(b.name)).slice(0, 5);
  }, [data.userSkills]);

  const hasSessions = monthData.some((month) => month.completed > 0 || month.scheduled > 0);
  const hasRequests = data.exchanges.length > 0;
  const hasCategories = categories.length > 0;
  const hasPopularSkills = popularSkills.length > 0;
  const chartTheme = {
    axis: { fill: '#747b85', fontSize: 10 },
    grid: '#e9ebee',
    tooltip: { border: '1px solid #e3e6e9', borderRadius: 8, fontSize: 11, boxShadow: '0 4px 14px rgba(32,33,36,.07)' },
  };

  return <div className="analytics-grid">
    <section className="panel analytics-panel">
      <div className="panel-top"><div><h2>Monthly session activity</h2><p>Completed and upcoming sessions from your account.</p></div></div>
      {hasSessions ? <><div className="analytics-legend"><span><i className="completed" />Completed</span><span><i className="scheduled" />Scheduled</span><span><i className="hours" />Learning hours</span></div><div className="analytics-chart"><ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={monthData} margin={{ top: 8, right: 2, bottom: 0, left: -24 }}>
          <CartesianGrid vertical={false} strokeDasharray="3 4" stroke={chartTheme.grid} />
          <XAxis dataKey="month" axisLine={false} tickLine={false} tick={chartTheme.axis} />
          <YAxis yAxisId="sessions" allowDecimals={false} axisLine={false} tickLine={false} tick={chartTheme.axis} />
          <YAxis yAxisId="hours" orientation="right" allowDecimals={false} axisLine={false} tickLine={false} tick={chartTheme.axis} />
          <Tooltip contentStyle={chartTheme.tooltip} />
          <Bar yAxisId="sessions" dataKey="completed" name="Completed sessions" fill="#53677e" radius={[3, 3, 0, 0]} />
          <Bar yAxisId="sessions" dataKey="scheduled" name="Scheduled sessions" fill="#c2c9d1" radius={[3, 3, 0, 0]} />
          <Line yAxisId="hours" type="monotone" dataKey="learningHours" name="Learning hours" stroke="#887e91" strokeWidth={2} dot={{ r: 2, fill: '#887e91' }} />
        </ComposedChart>
      </ResponsiveContainer></div></> : <Empty title="No session activity yet" detail="Completed and scheduled sessions will appear here." />}
    </section>

    <section className="panel analytics-panel">
      <div className="panel-top"><div><h2>Skill categories</h2><p>Your offered and wanted skills, grouped by category.</p></div></div>
      {hasCategories ? <div className="analytics-chart"><ResponsiveContainer width="100%" height="100%">
        <BarChart data={categories} layout="vertical" margin={{ top: 4, right: 12, bottom: 0, left: 4 }}>
          <CartesianGrid horizontal={false} strokeDasharray="3 4" stroke={chartTheme.grid} />
          <XAxis type="number" allowDecimals={false} axisLine={false} tickLine={false} tick={chartTheme.axis} />
          <YAxis type="category" dataKey="category" width={92} axisLine={false} tickLine={false} tick={chartTheme.axis} />
          <Tooltip contentStyle={chartTheme.tooltip} />
          <Bar dataKey="count" name="Listed skills" fill="#69798b" radius={[0, 4, 4, 0]} />
        </BarChart>
      </ResponsiveContainer></div> : <Empty title="No skill categories yet" detail="Add a skill to see your distribution." />}
    </section>

    <section className="panel analytics-panel">
      <div className="panel-top"><div><h2>Exchange requests</h2><p>Current status of requests you sent or received.</p></div></div>
      {hasRequests ? <div className="analytics-chart"><ResponsiveContainer width="100%" height="100%">
        <BarChart data={requestStats} layout="vertical" margin={{ top: 4, right: 18, bottom: 0, left: 4 }}>
          <CartesianGrid horizontal={false} strokeDasharray="3 4" stroke={chartTheme.grid} />
          <XAxis type="number" allowDecimals={false} axisLine={false} tickLine={false} tick={chartTheme.axis} />
          <YAxis type="category" dataKey="status" width={76} axisLine={false} tickLine={false} tick={chartTheme.axis} />
          <Tooltip contentStyle={chartTheme.tooltip} />
          <Bar dataKey="count" name="Requests" fill="#788596" radius={[0, 4, 4, 0]} />
        </BarChart>
      </ResponsiveContainer></div> : <Empty title="No exchange requests yet" detail="Request activity will be summarized here." />}
    </section>

    <section className="panel analytics-panel">
      <div className="panel-top"><div><h2>Popular skills</h2><p>Most offered skills across visible member profiles.</p></div></div>
      {hasPopularSkills ? <div className="popular-skill-list">{popularSkills.map((skill, index) => <div className="popular-skill-row" key={skill.name}>
        <span className="popular-skill-rank">{String(index + 1).padStart(2, '0')}</span>
        <strong>{skill.name}</strong>
        <span>{skill.teachers} {skill.teachers === 1 ? 'teacher' : 'teachers'}</span>
      </div>)}</div> : <Empty title="No offered skills yet" detail="Skills offered by members will appear here." />}
    </section>
  </div>;
}

export function SessionRow({ session, data }: { session: Session; data: WorkspaceData }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const update = () => setNow(Date.now());
    const firstCheck = window.setTimeout(update, 0);
    const minuteCheck = window.setInterval(update, 60_000);
    return () => {
      window.clearTimeout(firstCheck);
      window.clearInterval(minuteCheck);
    };
  }, []);
  const joinAvailable = session.status === 'scheduled' && Boolean(session.meeting_room_id) && now !== null && now >= new Date(session.starts_at).getTime() - 10 * 60_000;
  const person = data.profiles.find(
    (p) => p.id === (session.host_id === data.viewer.id ? session.partner_id : session.host_id)
  );
  const exchange = data.exchanges.find((item) => item.id === session.exchange_request_id);
  const skillTaught = exchange ? (exchange.sender_id === data.viewer.id ? exchange.offered_skill_name : exchange.wanted_skill_name) : session.skill_name;
  const skillLearned = exchange ? (exchange.sender_id === data.viewer.id ? exchange.wanted_skill_name : exchange.offered_skill_name) : '';
  return (
    <div className="session-row session-row-meeting">
      <span className="session-date">
        <small>{formatDate(session.starts_at, { month: 'short' })}</small>
        <b>{formatDate(session.starts_at, { day: 'numeric' })}</b>
      </span>
      <span className="session-info">
        <strong>{session.title}</strong>
        <span>
          <Avatar person={person} size={18} />
          {person?.full_name || 'SkillSwap member'} <i /> {formatDate(session.starts_at, { hour: 'numeric', minute: '2-digit' })} <i /> {session.status.replace('_', ' ')}
        </span>
        <small className="session-skill">Teaching: {skillTaught || 'Skill exchange'}{skillLearned ? ` · Learning: ${skillLearned}` : ''} · {session.duration_minutes} min</small>
      </span>
      {joinAvailable ? (
        <NavLink to={'/meeting/' + session.id} className="session-join" aria-label={'Join meeting: ' + session.title}>
          <Video size={16} /> Join meeting
        </NavLink>
      ) : <span className="session-join-locked">{session.status === 'scheduled' ? session.meeting_room_id ? 'Join opens 10 min before' : 'Meeting link unavailable' : session.status.replace('_', ' ')}</span>}
    </div>
  );
}

export function MatchRow({ match, onClick }: { match: MatchResult; onClick: () => void }) {
  return (
    <button className="match-row" onClick={onClick}>
      <Avatar person={match.person} size={39} />
      <span>
        <strong>{match.person.full_name}</strong>
        <small>
          Teaches {match.teaches.name}
          {match.offered ? ' · Learns ' + match.offered.name : ''}
        </small>
      </span>
      <Pill>{match.score}% match</Pill>
      <ArrowRight size={16} />
    </button>
  );
}

export function ActivityList({ rows, onRead }: { rows: Notification[]; onRead?: (id: string) => void }) {
  return rows.length ? (
    <div className="activity-list">
      {rows.map((a) => (
        <div
          key={a.id}
          className="activity-row"
          onClick={() => {
            if (!a.is_read && onRead) onRead(a.id);
          }}
          style={{ opacity: a.is_read ? 0.72 : 1, cursor: onRead && !a.is_read ? 'pointer' : 'default' }}
        >
          <span className="mini-icon mint">
            <ActivityIcon size={16} />
          </span>
          <div>
            <strong>{a.title}</strong>
            <small>{a.body || formatDate(a.created_at)}</small>
          </div>
          <small>{formatDate(a.created_at)}</small>
        </div>
      ))}
    </div>
  ) : (
    <Empty title="You’re all caught up" detail="New updates will appear here." />
  );
}

export default function Dashboard({
  data,
  openMatch,
  launch,
}: {
  data: WorkspaceData;
  openMatch: (m: MatchResult) => void;
  launch: (key: string) => void;
}) {
  const stats = [
    {
      label: 'Pending requests',
      value: data.stats.pendingRequests,
      suffix: '',
      icon: Clock3,
      tone: 'amber',
      caption: 'Waiting for a response',
    },
    {
      label: 'Active exchanges',
      value: data.stats.activeExchanges,
      suffix: '',
      icon: Users,
      tone: 'mint',
      caption: 'Ready to schedule and learn',
    },
    {
      label: 'Sessions completed',
      value: data.stats.completedSessions,
      suffix: '',
      icon: Clock3,
      tone: 'neutral',
      caption: `${data.stats.teachingHours}h taught`,
    },
    {
      label: 'Hours learning',
      value: data.stats.learningHours,
      suffix: '',
      icon: BookOpen,
      tone: 'lavender',
      caption: 'Hours from completed learning sessions',
    },
  ];

  const now = new Date();
  const upcoming = data.sessions
    .filter((s) => s.status === 'scheduled' && new Date(s.starts_at).getTime() + s.duration_minutes * 60_000 >= now.getTime())
    .slice(0, 2);
  const pending = data.exchanges.filter((e) => e.status === 'pending');
  const suggested = matches(data).slice(0, 2);
  const progress = completion(data.viewer);
  const firstName = data.viewer.full_name.trim().split(/\s+/)[0] || 'there';

  return (
    <>
      <Heading
        title="Overview"
        description="Here’s what’s happening in your learning workspace."
        action={
          <div className="date-chip">
            <CalendarDays size={16} />
            {formatDate(now.toISOString(), { weekday: 'long', month: 'long', day: 'numeric' })}
          </div>
        }
      />

      <section className="hero dashboard-hero">
        <div className="hero-content">
          <div className="hero-tag">
            <Sparkles size={13} /> YOUR LEARNING JOURNEY
          </div>
          <h2>
            Welcome back, {firstName}! <span className="wave">👋</span>
          </h2>
          <p>Keep your skill exchange moving. Find a partner, plan a session, or pick up where you left off.</p>
          <div className="dashboard-hero-actions">
            <NavLink to="/explore" className="btn hero-btn">Explore skills <ArrowRight size={16} /></NavLink>
            <button type="button" className="dashboard-secondary-action" onClick={() => launch('session')}>
              <CalendarDays size={15} /> Schedule session
            </button>
          </div>
        </div>
        <div className="dashboard-hero-summary" aria-label="Your exchange summary">
          <div className="dashboard-summary-heading">
            <span className="dashboard-summary-icon"><ActivityIcon size={16} /></span>
            <span><strong>Your exchange snapshot</strong><small>Current workspace activity</small></span>
          </div>
          <div className="dashboard-summary-stats">
            <div><strong>{data.stats.activeExchanges}</strong><span>active exchanges</span></div>
            <div><strong>{data.stats.teachingSkillsCount}</strong><span>skills offered</span></div>
            <div><strong>{data.stats.learningInterestsCount}</strong><span>skills to learn</span></div>
          </div>
          {data.stats.learningInterestsCount === 0 && <NavLink className="dashboard-summary-link" to="/profile">Add a learning goal <ArrowRight size={14} /></NavLink>}
        </div>
      </section>

      <div className="stats-grid">
        {stats.map(({ label, value, suffix, icon: Icon, tone, caption }) => (
          <article className="panel stat" key={label}>
            <div className="stat-label">
              <span className={'stat-icon ' + tone}>
                <Icon size={19} />
              </span>
              <span>{label}</span>
            </div>
            <div className="stat-value">
              {value} {suffix && <small>{suffix}</small>}
            </div>
            <p>{caption}</p>
          </article>
        ))}
      </div>

      <div className="dashboard-grid">
        <WeeklyChart data={data} />

        <section className="panel upcoming-panel">
          <div className="panel-top">
            <div>
              <h2>Upcoming sessions</h2>
              <p>Make time to learn something new.</p>
            </div>
            <span className="mini-icon sky">
              <CalendarDays size={17} />
            </span>
          </div>
          <div className="sessions-list">
            {upcoming.length ? (
              upcoming.map((s) => <SessionRow key={s.id} data={data} session={s} />)
            ) : (
              <Empty title="No upcoming sessions" detail="Book a session with a learning partner." />
            )}
          </div>
          <NavLink className="outline-link" to="/schedule">
            View schedule <ArrowRight size={15} />
          </NavLink>
        </section>

        <section className="panel lower-panel">
          <div className="panel-top">
            <div>
              <h2>Recommended partners</h2>
              <p>Find people whose skills complement yours.</p>
            </div>
            <NavLink to="/matches" className="text-btn">
              View all <ArrowRight size={15} />
            </NavLink>
          </div>
          {suggested.length ? (
            suggested.map((m) => <MatchRow key={m.person.id} match={m} onClick={() => openMatch(m)} />)
          ) : (
            <Empty title="No matches yet" detail="Add a skill to see suggested partners." />
          )}
        </section>

        <section className="panel lower-panel">
          <div className="panel-top">
            <div>
              <h2>Exchange requests</h2>
              <p>Keep track of your skill swaps.</p>
            </div>
            <Pill tone="amber">{pending.length} pending</Pill>
          </div>
          {pending.length ? (
            pending.slice(0, 2).map((e) => {
              const p = data.profiles.find((pr) => pr.id === (e.sender_id === data.viewer.id ? e.receiver_id : e.sender_id));
              return (
                <NavLink key={e.id} to="/exchanges" className="match-row">
                  <Avatar person={p} size={34} />
                  <span>
                    <strong>{p?.full_name || 'SkillSwap member'}</strong>
                    <small>
                      {e.offered_skill_name} ↔ {e.wanted_skill_name}
                    </small>
                  </span>
                  {e.sender_id === data.viewer.id ? <ArrowUpRight size={17} /> : <ArrowDownLeft size={17} />}
                </NavLink>
              );
            })
          ) : (
            <Empty title="No pending requests" />
          )}
          <NavLink to="/exchanges" className="outline-link">
            Manage requests <ArrowRight size={15} />
          </NavLink>
        </section>

        <section className="panel lower-panel">
          <div className="panel-top">
            <div>
              <h2>Recent activity</h2>
              <p>Updates from across your workspace.</p>
            </div>
          </div>
          <ActivityList rows={data.notifications.slice(0, 4)} />
        </section>

        <div className="dashboard-stack">
          <section className="panel lower-panel">
            <div className="panel-top">
              <div>
                <h2>Profile completion</h2>
                <p>Help the right partners find you.</p>
              </div>
              <Pill>{progress}%</Pill>
            </div>
            <div className="progress">
              <span style={{ width: progress + '%' }} />
            </div>
            <NavLink to="/profile" className="text-btn">
              Update profile <ArrowRight size={15} />
            </NavLink>
          </section>

          <section className="panel lower-panel">
            <h2>Quick actions</h2>
            <div className="quick-grid">
              <NavLink to="/explore">
                <Compass size={16} /> Explore skills
              </NavLink>
              <button onClick={() => launch('skill')}>
                <Plus size={16} /> Add skill
              </button>
              <NavLink to="/matches">
                <Sparkles size={16} /> Find match
              </NavLink>
              <button onClick={() => launch('session')}>
                <CalendarDays size={16} /> Schedule session
              </button>
              <button onClick={() => launch('start-now')}>
                <Video size={16} /> Start now
              </button>
            </div>
          </section>
        </div>
      </div>

      <DashboardAnalytics data={data} />
    </>
  );
}
