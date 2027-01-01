import { useCallback, useEffect, useMemo, useState } from 'react';
import { JaaSMeeting } from '@jitsi/react-sdk';
import { ArrowLeft, CheckCircle2, Clock3, ShieldAlert, Video } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { sessionService } from '../services/sessionService';
import type { Session, WorkspaceData } from '../types/database';
import { Avatar } from '../ui';

export function MeetingPage({ data, notify, refresh }: { data: WorkspaceData; notify: (message: string) => void; refresh: () => Promise<void> }) {
  const { sessionId } = useParams();
  const session = data.sessions.find((item) => item.id === sessionId);
  const [access, setAccess] = useState<Session | null>(null);
  const [error, setError] = useState('');
  const [now, setNow] = useState<number | null>(null);
  const partnerId = session?.host_id === data.viewer.id ? session.partner_id : session?.host_id;
  const partner = data.profiles.find((person) => person.id === partnerId);
  const availableAt = session ? new Date(session.starts_at).getTime() - 10 * 60_000 : 0;
  const canJoin = Boolean(session && session.status !== 'cancelled' && session.status !== 'completed' && now !== null && now >= availableAt);
  const isParticipant = Boolean(session && (session.host_id === data.viewer.id || session.partner_id === data.viewer.id));
  const accessError = !sessionId || !isParticipant ? 'This meeting is unavailable or you are not a participant.' : error;
  const title = useMemo(() => session?.title ?? 'Session', [session?.title]);
  const jaasAppId = import.meta.env.VITE_JAAS_APP_ID?.trim();
  const jaasUserInfo = useMemo(() => ({
    displayName: data.viewer.full_name.trim() || data.viewer.email,
    email: data.viewer.email,
  }), [data.viewer.email, data.viewer.full_name]);
  const jaasConfig = useMemo(() => ({
    prejoinPageEnabled: false,
    startWithAudioMuted: true,
  }), []);
  const setJaasIframePermissions = useCallback((container: HTMLDivElement) => {
    container.style.width = '100%';
    container.style.height = '100%';
    container.querySelector('iframe')?.setAttribute(
      'allow',
      'camera; microphone; fullscreen; display-capture; autoplay'
    );
  }, []);

  useEffect(() => {
    const firstCheck = window.setTimeout(() => setNow(Date.now()), 0);
    const minuteCheck = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => { window.clearTimeout(firstCheck); window.clearInterval(minuteCheck); };
  }, []);

  useEffect(() => {
    let active = true;
    if (!sessionId || !session || !isParticipant) return () => { active = false; };
    // Require an RLS-backed participant read before mounting the JaaS iframe.
    void sessionService.getSessionForParticipant(sessionId).then((result) => {
      if (active) setAccess(result);
    }).catch(() => {
      if (active) setError('Unable to verify meeting access. Please return to your sessions.');
    });
    return () => { active = false; };
  }, [data.viewer.id, isParticipant, session, sessionId]);

  if (accessError) return <section className="meeting-error panel"><ShieldAlert size={28} /><h1>Meeting access denied</h1><p>{accessError}</p><Link className="btn primary" to="/schedule">Back to meetings</Link></section>;
  if (!access || !session) return <section className="panel meeting-loading">Verifying your session…</section>;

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

      <div className="meeting-notice"><ShieldAlert size={16} /><span>SkillSwap verifies your session access before loading the live room. Keep the session link private and share it only with your exchange partner.</span></div>

      {canJoin && access.meeting_room_id ? (
        jaasAppId ? (
          <section className="jaas-meeting-frame" aria-label="Live video meeting">
            <JaaSMeeting
              appId={jaasAppId}
              roomName={access.meeting_room_id}
              userInfo={jaasUserInfo}
              configOverwrite={jaasConfig}
              getIFrameRef={setJaasIframePermissions}
            />
          </section>
        ) : (
          <section className="panel meeting-setup-error" role="status">
            <Video size={22} />
            <strong>Live video is not configured</strong>
            <span>Set VITE_JAAS_APP_ID in the frontend environment, then rebuild and redeploy the app.</span>
          </section>
        )
      ) : <div className="meeting-wait panel"><Clock3 size={22} /><strong>Join opens 10 minutes before your session</strong><span>{new Date(session.starts_at).toLocaleString()}</span></div>}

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
