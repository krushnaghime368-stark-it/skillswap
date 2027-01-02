import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, CheckCircle2, Clock3, ShieldAlert, Video } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { DailyMeeting } from '../components/DailyMeeting';
import { requestDailyMeetingAccess, type DailyMeetingAccess } from '../services/dailyMeetingService';
import { sessionService } from '../services/sessionService';
import type { WorkspaceData } from '../types/database';
import { Avatar } from '../ui';

export function MeetingPage({ data, notify, refresh }: { data: WorkspaceData; notify: (message: string) => void; refresh: () => Promise<void> }) {
  const { sessionId } = useParams();
  const navigate = useNavigate();
  const session = data.sessions.find((item) => item.id === sessionId);
  const [accessResult, setAccessResult] = useState<{ key: string; access?: DailyMeetingAccess; error?: string } | null>(null);
  const [now, setNow] = useState<number | null>(null);
  const partnerId = session?.host_id === data.viewer.id ? session.partner_id : session?.host_id;
  const partner = data.profiles.find((person) => person.id === partnerId);
  const availableAt = session ? new Date(session.starts_at).getTime() - 10 * 60_000 : 0;
  const canJoin = Boolean(session && session.status !== 'cancelled' && session.status !== 'completed' && now !== null && now >= availableAt);
  const isParticipant = Boolean(session && (session.host_id === data.viewer.id || session.partner_id === data.viewer.id));
  const accessKey = session ? [session.id, session.status, session.starts_at, session.exchange_request_id, session.host_id, session.partner_id, data.viewer.id, canJoin].join(':') : '';
  const dailyAccess = accessResult?.key === accessKey ? accessResult.access ?? null : null;
  const error = accessResult?.key === accessKey ? accessResult.error ?? '' : '';
  const accessError = !sessionId || !isParticipant ? 'This meeting is unavailable or you are not a participant.' : '';
  const title = useMemo(() => session?.title ?? 'Session', [session?.title]);

  useEffect(() => {
    const firstCheck = window.setTimeout(() => setNow(Date.now()), 0);
    const minuteCheck = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => { window.clearTimeout(firstCheck); window.clearInterval(minuteCheck); };
  }, []);

  useEffect(() => {
    let active = true;
    if (!sessionId || !accessKey || !isParticipant || !canJoin) return () => { active = false; };
    void (async () => {
      try {
        await sessionService.getSessionForParticipant(sessionId);
        const authorization = await requestDailyMeetingAccess(sessionId);
        if (active) setAccessResult({ key: accessKey, access: authorization });
      } catch (cause) {
        if (active) {
          setAccessResult({ key: accessKey, error: cause instanceof Error ? cause.message : 'Unable to verify meeting access.' });
        }
      }
    })();
    return () => { active = false; };
  }, [accessKey, canJoin, isParticipant, sessionId]);

  if (accessError) return <section className="meeting-error panel"><ShieldAlert size={28} /><h1>Meeting access denied</h1><p>{accessError}</p><Link className="btn primary" to="/schedule">Back to meetings</Link></section>;
  if (!session) return <section className="panel meeting-loading">Verifying your session…</section>;

  const completionPending = session.status === 'host_completed' || session.status === 'partner_completed';
  const alreadyConfirmed = session.status === (session.host_id === data.viewer.id ? 'host_completed' : 'partner_completed') || session.status === 'completed';
  const confirmDone = async () => {
    try {
      await sessionService.confirmCompletion(session.id);
      await refresh();
      notify('Your completion was recorded. The session closes when both participants confirm.');
    } catch (cause) {
      notify(cause instanceof Error ? cause.message : 'Could not update session status.');
    }
  };

  return (
    <div className="meeting-page">
      <header className="meeting-header">
        <Link to="/" aria-label="Back to dashboard"><ArrowLeft size={18} /> Dashboard</Link>
        <div className="meeting-heading"><span className="meeting-live"><Video size={15} /> LIVE SESSION</span><h1>{title}</h1><p><Clock3 size={14} /> {session.duration_minutes} minutes · {new Date(session.starts_at).toLocaleString()}</p></div>
        <div className="meeting-person"><Avatar person={partner} size={34} /><span><small>Exchange partner</small><strong>{partner?.full_name ?? 'Participant'}</strong></span></div>
      </header>

      <div className="meeting-notice"><ShieldAlert size={16} /><span>Your meeting token is issued only after the backend verifies your identity and accepted session membership.</span></div>

      {session.status === 'cancelled' ? (
        <section className="meeting-wait panel"><ShieldAlert size={22} /><strong>This session was cancelled</strong></section>
      ) : session.status === 'completed' ? (
        <section className="meeting-wait panel"><CheckCircle2 size={22} /><strong>This session is complete</strong></section>
      ) : !canJoin ? (
        <div className="meeting-wait panel"><Clock3 size={22} /><strong>Join opens 10 minutes before your session</strong><span>{new Date(session.starts_at).toLocaleString()}</span></div>
      ) : error ? (
        <section className="meeting-error panel"><ShieldAlert size={24} /><h2>Could not prepare the secure meeting</h2><p>{error}</p><button className="btn secondary" onClick={() => navigate('/schedule')}>Back to meetings</button></section>
      ) : dailyAccess ? (
        <DailyMeeting
          url={dailyAccess.url}
          token={dailyAccess.token}
          displayName={data.viewer.full_name || data.viewer.email}
          onLeave={() => navigate('/schedule')}
        />
      ) : (
        <section className="panel meeting-loading">Verifying your session and preparing the secure video room…</section>
      )}

      <footer className="meeting-footer">
        <span><strong>{partner?.full_name ?? 'Your partner'}</strong> · {session.skill_name || 'Skill exchange'} · {session.duration_minutes} min</span>
        {session.status === 'completed' ? <span className="completion-state"><CheckCircle2 size={17} /> Both participants completed this session</span> : (
          <button className="btn primary" disabled={alreadyConfirmed || !canJoin} onClick={() => void confirmDone()}>
            <CheckCircle2 size={16} /> {alreadyConfirmed ? 'Completion confirmed' : completionPending ? 'Confirm session complete' : 'Mark session complete'}
          </button>
        )}
      </footer>
    </div>
  );
}
