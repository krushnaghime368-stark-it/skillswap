import { useEffect, useMemo, useState } from 'react';
import { NavLink } from 'react-router-dom';
import {
  Activity as ActivityIcon,
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Compass,
  GraduationCap,
  Plus,
  Sparkles,
  Timer,
  Users,
  Video,
} from 'lucide-react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Avatar, Empty, Pill } from './ui';
import { completion, formatDate, hours, matches } from './model';
import { getJitsiMeetingUrl } from './services/sessionService';
import type { MatchResult, Notification, Session, WorkspaceData } from './types/database';

function WeeklyChart({ data }: { data: WorkspaceData }) {
  const [period, setPeriod] = useState<'weekly' | 'monthly' | 'yearly'>('weekly');
  const [periodOffset, setPeriodOffset] = useState(0);
  const [mode, setMode] = useState<'area' | 'bar'>('area');

  const chart = useMemo(() => {
    const ref = new Date();
    ref.setUTCHours(12, 0, 0, 0);
    const buckets: { label: string; start: Date; end: Date }[] = [];

    if (period === 'weekly') {
      const start = new Date(ref);
      start.setUTCDate(ref.getUTCDate() - ((ref.getUTCDay() + 6) % 7));
      start.setUTCDate(start.getUTCDate() - 7 * periodOffset);
      for (let n = 0; n < 7; n += 1) {
        const day = new Date(start);
        day.setUTCDate(start.getUTCDate() + n);
        buckets.push({ label: formatDate(day.toISOString(), { weekday: 'short', timeZone: 'UTC' }), start: day, end: day });
      }
    } else if (period === 'monthly') {
      const first = new Date(Date.UTC(ref.getUTCFullYear(), ref.getUTCMonth() - periodOffset, 1, 12));
      const daysInMonth = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
      const weeks = Math.ceil(daysInMonth / 7);
      for (let n = 0; n < weeks; n += 1) {
        const firstDay = n * 7 + 1;
        const lastDay = Math.min(firstDay + 6, daysInMonth);
        buckets.push({
          label: `Week ${n + 1}`,
          start: new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), firstDay, 12)),
          end: new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), lastDay, 12)),
        });
      }
    } else {
      const year = ref.getUTCFullYear() - periodOffset;
      for (let month = 0; month < 12; month += 1) {
        buckets.push({
          label: formatDate(new Date(Date.UTC(year, month, 1)).toISOString(), { month: 'short', timeZone: 'UTC' }),
          start: new Date(Date.UTC(year, month, 1, 12)),
          end: new Date(Date.UTC(year, month + 1, 0, 12)),
        });
      }
    }

    return buckets.map(({ label, start, end }) => {
      const startKey = start.toISOString().slice(0, 10);
      const endKey = end.toISOString().slice(0, 10);
      const daySessions = data.sessions.filter((s) => {
        const sessionDay = s.starts_at.slice(0, 10);
        return s.status === 'completed' && sessionDay >= startKey && sessionDay <= endKey;
      });
      const learningMins = daySessions
        .filter((s) => s.partner_id === data.viewer.id)
        .reduce((acc, s) => acc + s.duration_minutes, 0);
      const teachingMins = daySessions
        .filter((s) => s.host_id === data.viewer.id)
        .reduce((acc, s) => acc + s.duration_minutes, 0);

      return {
        day: label,
        dateLabel: startKey === endKey
          ? formatDate(start.toISOString(), { weekday: 'long', month: 'short', day: 'numeric', timeZone: 'UTC' })
          : `${formatDate(start.toISOString(), { month: 'short', day: 'numeric', timeZone: 'UTC' })} – ${formatDate(end.toISOString(), { month: 'short', day: 'numeric', timeZone: 'UTC' })}`,
        Learning: hours(learningMins),
        Teaching: hours(teachingMins),
      };
    });
  }, [data.sessions, data.viewer.id, period, periodOffset]);

  const totalLearn = Number(chart.reduce((v, p) => v + p.Learning, 0).toFixed(1));
  const totalTeach = Number(chart.reduce((v, p) => v + p.Teaching, 0).toFixed(1));
  const totalHrs = Number((totalLearn + totalTeach).toFixed(1));
  const hasWeeklyActivity = chart.some((point) => point.Learning > 0 || point.Teaching > 0);
  const peak = useMemo(() => {
    const today = new Date();
    today.setUTCHours(12, 0, 0, 0);
    let rangeStart: Date;
    let rangeEnd: Date;
    if (period === 'weekly') {
      rangeStart = new Date(today);
      rangeStart.setUTCDate(today.getUTCDate() - ((today.getUTCDay() + 6) % 7));
      rangeStart.setUTCDate(rangeStart.getUTCDate() - 7 * periodOffset);
      rangeEnd = new Date(rangeStart);
      rangeEnd.setUTCDate(rangeStart.getUTCDate() + 6);
    } else if (period === 'monthly') {
      rangeStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - periodOffset, 1));
      rangeEnd = new Date(Date.UTC(rangeStart.getUTCFullYear(), rangeStart.getUTCMonth() + 1, 0));
    } else {
      const year = today.getUTCFullYear() - periodOffset;
      rangeStart = new Date(Date.UTC(year, 0, 1));
      rangeEnd = new Date(Date.UTC(year, 11, 31));
    }
    const startKey = rangeStart.toISOString().slice(0, 10);
    const endKey = rangeEnd.toISOString().slice(0, 10);
    const sessionsByDay = new Map<string, number>();
    data.sessions.filter((session) => session.status === 'completed').forEach((session) => {
      const key = session.starts_at.slice(0, 10);
      if (key >= startKey && key <= endKey) {
        sessionsByDay.set(key, (sessionsByDay.get(key) ?? 0) + session.duration_minutes);
      }
    });
    const peakDay = [...sessionsByDay.entries()].sort((a, b) => b[1] - a[1])[0];
    return peakDay
      ? formatDate(`${peakDay[0]}T12:00:00Z`, { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })
      : '—';
  }, [data.sessions, period, periodOffset]);
  const chartMax = Math.max(4, Math.ceil(Math.max(...chart.map((p) => Math.max(p.Teaching, p.Learning))) + 1));
  const periodLabel = useMemo(() => {
    const today = new Date();
    today.setUTCHours(12, 0, 0, 0);
    if (period === 'weekly') {
      const start = new Date(today);
      start.setUTCDate(today.getUTCDate() - ((today.getUTCDay() + 6) % 7) - 7 * periodOffset);
      const end = new Date(start);
      end.setUTCDate(start.getUTCDate() + 6);
      return `${formatDate(start.toISOString(), { month: 'short', day: 'numeric', timeZone: 'UTC' })} – ${formatDate(end.toISOString(), { month: 'short', day: 'numeric', timeZone: 'UTC' })}`;
    }
    if (period === 'monthly') {
      return formatDate(new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - periodOffset, 1)).toISOString(), { month: 'long', year: 'numeric', timeZone: 'UTC' });
    }
    return String(today.getUTCFullYear() - periodOffset);
  }, [period, periodOffset]);

  return (
    <section className="panel chart-panel dashboard-chart">
      <div className="panel-top">
        <div>
          <h2>{period[0].toUpperCase() + period.slice(1)} activity</h2>
          <p>Track your completed learning and teaching sessions.</p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div className="chart-mode-toggle">
            <button
              type="button"
              aria-pressed={mode === 'area'}
              onClick={() => setMode('area')}
              className={mode === 'area' ? 'selected' : ''}
            >
              Area
            </button>
            <button
              type="button"
              aria-pressed={mode === 'bar'}
              onClick={() => setMode('bar')}
              className={mode === 'bar' ? 'selected' : ''}
            >
              Bar
            </button>
          </div>
          <div className="activity-controls">
            <div className="activity-period-toggle" role="group" aria-label="Activity date range">
              {(['weekly', 'monthly', 'yearly'] as const).map((value) => (
                <button key={value} type="button" aria-pressed={period === value} className={period === value ? 'selected' : ''} onClick={() => { setPeriod(value); setPeriodOffset(0); }}>
                  {value[0].toUpperCase() + value.slice(1)}
                </button>
              ))}
            </div>
            <div className="activity-period-nav">
              <button type="button" aria-label={`View previous ${period} period`} onClick={() => setPeriodOffset((offset) => offset + 1)}><ChevronLeft size={15} /></button>
              <button type="button" aria-label={`View next ${period} period`} disabled={periodOffset === 0} onClick={() => setPeriodOffset((offset) => Math.max(0, offset - 1))}><ChevronRight size={15} /></button>
            </div>
            <span className="activity-period-label">{periodLabel}</span>
          </div>
        </div>
      </div>

      <div className="weekly-summary-grid">
        <div><small>Total</small><strong>{totalHrs} hrs</strong></div>
        <div className="learning-summary"><small>Learning</small><strong>{totalLearn} hrs</strong></div>
        <div className="teaching-summary"><small>Teaching</small><strong>{totalTeach} hrs</strong></div>
        <div><small>Most active day</small><strong>{peak}</strong></div>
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
                  <stop offset="0%" stopColor="var(--learning)" stopOpacity={0.14} />
                  <stop offset="100%" stopColor="var(--learning)" stopOpacity={0.01} />
                </linearGradient>
                <linearGradient id="teaching-fill" x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0%" stopColor="var(--teaching)" stopOpacity={0.14} />
                  <stop offset="100%" stopColor="var(--teaching)" stopOpacity={0.01} />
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
                  payload?.[0]?.payload?.dateLabel || String(_label)
                }
                contentStyle={{ border: '1px solid #e2e8f0', borderRadius: 10, fontSize: 12, boxShadow: '0 4px 12px rgba(15,23,42,0.08)' }}
              />
              <Area type="monotone" dataKey="Learning" stroke="var(--learning)" strokeWidth={2.1} fill="url(#learning-fill)" activeDot={{ r: 4 }} />
              <Area type="monotone" dataKey="Teaching" stroke="var(--teaching)" strokeWidth={2.1} fill="url(#teaching-fill)" activeDot={{ r: 5 }} />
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
                  payload?.[0]?.payload?.dateLabel || String(_label)
                }
                contentStyle={{ border: '1px solid #e2e8f0', borderRadius: 10, fontSize: 12, boxShadow: '0 4px 12px rgba(15,23,42,0.08)' }}
              />
              <Bar dataKey="Learning" fill="var(--learning)" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Teaching" fill="var(--teaching)" radius={[6, 6, 0, 0]} />
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>
      </> : <div className="weekly-empty"><Empty title={`No completed sessions this ${period === 'weekly' ? 'week' : period === 'monthly' ? 'month' : 'year'}`} detail="Your learning and teaching hours will appear here after a session is completed." action={<NavLink className="btn secondary" to="/schedule"><CalendarDays size={15} /> Schedule a session</NavLink>} /></div>}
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
          <Bar yAxisId="sessions" dataKey="completed" name="Completed sessions" fill="var(--completed)" radius={[3, 3, 0, 0]} />
          <Bar yAxisId="sessions" dataKey="scheduled" name="Scheduled sessions" fill="var(--active)" radius={[3, 3, 0, 0]} />
          <Line yAxisId="hours" type="monotone" dataKey="learningHours" name="Learning hours" stroke="var(--learning)" strokeWidth={2} dot={{ r: 2, fill: 'var(--learning)' }} />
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
          <Bar dataKey="count" name="Listed skills" fill="var(--teaching)" radius={[0, 4, 4, 0]} />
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
          <Bar dataKey="count" name="Requests" fill="var(--pending)" radius={[0, 4, 4, 0]} />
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
  const startsIn = now === null ? '' : (() => {
    const minutes = Math.ceil((new Date(session.starts_at).getTime() - now) / 60_000);
    if (minutes <= 0) return 'Starting now';
    if (minutes < 60) return `Starts in ${minutes} min`;
    const remainingHours = Math.ceil(minutes / 60);
    if (remainingHours < 24) return `Starts in ${remainingHours}h`;
    return `Starts in ${Math.ceil(remainingHours / 24)} days`;
  })();
  return (
    <div className="session-row session-row-meeting">
      <span className="session-date">
        <small>{formatDate(session.starts_at, { month: 'short' })}</small>
        <b>{formatDate(session.starts_at, { day: 'numeric' })}</b>
        <small className="session-weekday">{formatDate(session.starts_at, { weekday: 'short' })}</small>
      </span>
      <div className="session-info">
        <div className="session-title-line">
          <strong>{session.title}</strong>
          <span className="session-status-chip">Scheduled</span>
        </div>
        <span className="session-partner-line">
          <Avatar person={person} size={18} />
          {person?.full_name || 'SkillSwap member'}
        </span>
        <span className="session-skill-line">
          <span className="session-skill-detail teaching-chip"><Sparkles size={13} /> Teaching <b>{skillTaught || 'Skill exchange'}</b></span>
          {skillLearned && <span className="session-skill-detail learning-chip"><GraduationCap size={13} /> Learning <b>{skillLearned}</b></span>}
        </span>
        <span className="session-meta-line">
          <span><Clock3 size={13} /> {formatDate(session.starts_at, { hour: 'numeric', minute: '2-digit' })}</span>
          <span><Timer size={13} /> {session.duration_minutes} min</span>
          {startsIn && <span className="session-countdown">{startsIn}</span>}
        </span>
      </div>
      {joinAvailable ? (
        <a href={getJitsiMeetingUrl(session.meeting_room_id)} target="_blank" rel="noopener noreferrer" className="session-join" aria-label={'Join meeting: ' + session.title}>
          <Video size={16} /> Join session
        </a>
      ) : session.status === 'scheduled' && !session.meeting_room_id ? <span className="session-join-locked">Meeting link unavailable</span> : <span className="session-join-locked">Join opens 10 min before</span>}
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
          <span className="mini-icon active">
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
  data, openMatch, launch,
}: { data: WorkspaceData; openMatch: (m: MatchResult) => void; launch: (key: string) => void }) {
  const stats = [
    { label: 'Pending requests', value: data.stats.pendingRequests, icon: Clock3, tone: 'pending', caption: 'Waiting for a response', to: '/exchanges' },
    { label: 'Active exchanges', value: data.stats.activeExchanges, icon: Users, tone: 'active', caption: 'Ready to schedule and learn', to: '/exchanges' },
    { label: 'Sessions completed', value: data.stats.completedSessions, icon: CheckCircle2, tone: 'completed', caption: data.stats.teachingHours + 'h taught', to: '/schedule' },
    { label: 'Hours learning', value: data.stats.learningHours, icon: BookOpen, tone: 'learning', caption: 'Hours from completed learning sessions', to: '/learning' },
  ];
  const now = new Date();
  const upcoming = data.sessions
    .filter((s) => s.status === 'scheduled' && new Date(s.starts_at).getTime() + s.duration_minutes * 60_000 >= now.getTime())
    .sort((a, b) => new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime())
    .slice(0, 3);
  const pending = data.exchanges.filter((e) => e.status === 'pending');
  const suggested = matches(data).slice(0, 2);
  const progress = completion(data.viewer);
  const firstName = data.viewer.full_name.trim().split(/\s+/)[0] || 'there';
  const mySkills = data.userSkills.filter((skill) => skill.user_id === data.viewer.id);
  const teachingSkills = mySkills.filter((skill) => skill.direction === 'teach');
  const learningSkills = mySkills.filter((skill) => skill.direction === 'learn');
  return <div className="dashboard-page">
    <header className="dashboard-header">
    <div className="dashboard-welcome">
      <span className="dashboard-eyebrow"><Sparkles size={14} /> YOUR LEARNING SPACE</span>
      <h1>Welcome back, {firstName}</h1>
      <p>A little progress each day adds up. Ready to learn something new?</p>
    </div>
      <div className="dashboard-header-actions">
        <span className="date-chip"><CalendarDays size={16} />{formatDate(now.toISOString(), { weekday: 'long', month: 'long', day: 'numeric' })}</span>
        <NavLink to="/explore" className="btn primary dashboard-explore-action"><Compass size={15} /> Explore skills</NavLink>
      <button type="button" className="btn secondary dashboard-secondary-action" onClick={() => launch('session')}><CalendarDays size={15} /> Schedule session</button>
      </div>
    </header>
    <div className="stats-grid dashboard-stats">{stats.map(({ label, value, icon: Icon, tone, caption, to }) => <NavLink className={'panel stat stat-' + tone + ' dashboard-stat-link'} to={to} key={label} aria-label={`${label}: ${value}. ${caption}`}>
      <div className="stat-label"><span className={'stat-icon ' + tone}><Icon size={18} /></span><span>{label}</span></div><div className="stat-value">{value}</div><p>{caption}</p>
    </NavLink>)}</div>
    <div className="dashboard-grid dashboard-primary-grid">
      <WeeklyChart data={data} />
      <section className="panel upcoming-panel">
        <div className="panel-top"><div><h2>Upcoming sessions</h2><p>Make time to learn something new.</p></div><span className="mini-icon active"><CalendarDays size={17} /></span></div>
        <div className="sessions-list">{upcoming.length ? upcoming.map((s) => <SessionRow key={s.id} data={data} session={s} />) : <Empty title="No upcoming sessions" detail="Book a session with a learning partner." action={<button className="btn secondary" onClick={() => launch('session')}><CalendarDays size={15} /> Schedule your first session</button>} />}</div>
        <NavLink className="outline-link" to="/schedule">View schedule <ArrowRight size={15} /></NavLink>
      </section>
      <section className="panel lower-panel my-skills-panel">
        <div className="panel-top"><div><h2>My skills</h2><p>Skills you share and want to learn.</p></div><NavLink to="/skills" className="text-btn">Manage <ArrowRight size={15} /></NavLink></div>
        <div className="my-skills-columns">
          <div><h3><span className="skill-type-icon teaching"><Sparkles size={15} /></span>Skills offered <span className="skill-count">{teachingSkills.length}</span></h3>
            {teachingSkills.length ? <div className="dashboard-skill-list">{teachingSkills.slice(0, 4).map((skill) => <span className="dashboard-skill-chip teaching-chip" key={skill.id}>{skill.name}</span>)}</div> : <p className="my-skills-empty">No skills offered yet.</p>}</div>
          <div><h3><span className="skill-type-icon learning"><BookOpen size={15} /></span>Skills to learn <span className="skill-count">{learningSkills.length}</span></h3>
            {learningSkills.length ? <div className="dashboard-skill-list">{learningSkills.slice(0, 4).map((skill) => <span className="dashboard-skill-chip learning-chip" key={skill.id}>{skill.name}</span>)}</div> : <p className="my-skills-empty">No learning goals added.</p>}</div>
        </div>
        {learningSkills.length === 0 && <NavLink className="dashboard-goal-link" to="/profile"><Plus size={15} /> Add a learning goal <ArrowRight size={14} /></NavLink>}
      </section>
    </div>
    <div className="dashboard-lower-grid">
      <section className="panel lower-panel"><div className="panel-top"><div><h2>Recommended partners</h2><p>Find people whose skills complement yours.</p></div><NavLink to="/matches" className="text-btn">View all <ArrowRight size={15} /></NavLink></div>
        {suggested.length ? suggested.map((m) => <MatchRow key={m.person.id} match={m} onClick={() => openMatch(m)} />) : <Empty title="No matches yet" detail="Add a skill to see suggested partners." />}
      </section>
      <section className="panel lower-panel"><div className="panel-top"><div><h2>Exchange requests</h2><p>Keep track of your skill swaps.</p></div><Pill tone="amber">{pending.length} pending</Pill></div>
        {pending.length ? pending.slice(0, 2).map((e) => { const p = data.profiles.find((pr) => pr.id === (e.sender_id === data.viewer.id ? e.receiver_id : e.sender_id)); return <NavLink key={e.id} to="/exchanges" className="match-row"><Avatar person={p} size={34} /><span><strong>{p?.full_name || 'SkillSwap member'}</strong><small>{e.offered_skill_name} - {e.wanted_skill_name}</small></span>{e.sender_id === data.viewer.id ? <ArrowUpRight size={17} /> : <ArrowDownLeft size={17} />}</NavLink>; }) : <Empty title="No pending requests" />}
        <NavLink to="/exchanges" className="outline-link">Manage requests <ArrowRight size={15} /></NavLink>
      </section>
      <section className="panel lower-panel"><div className="panel-top"><div><h2>Recent activity</h2><p>Updates from across your workspace.</p></div></div><ActivityList rows={data.notifications.slice(0, 4)} /></section>
      <div className="dashboard-stack">
        <section className="panel lower-panel"><div className="panel-top"><div><h2>Profile completion</h2><p>Help the right partners find you.</p></div><Pill>{progress}%</Pill></div><div className="progress"><span style={{ width: progress + '%' }} /></div><NavLink to="/profile" className="text-btn">Update profile <ArrowRight size={15} /></NavLink></section>
        <section className="panel lower-panel"><h2>Quick actions</h2><div className="quick-grid"><NavLink to="/explore"><Compass size={16} /> Explore skills</NavLink><button onClick={() => launch('skill')}><Plus size={16} /> Add skill</button><NavLink to="/matches"><Sparkles size={16} /> Find match</NavLink><button onClick={() => launch('session')}><CalendarDays size={16} /> Schedule session</button><button onClick={() => launch('start-now')}><Video size={16} /> Start now</button></div></section>
      </div>
    </div>
    <DashboardAnalytics data={data} />
  </div>;
}
