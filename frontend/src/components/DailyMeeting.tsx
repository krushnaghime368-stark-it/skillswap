import { useCallback, useEffect, useState } from 'react';
import DailyIframe, { type DailyCall } from '@daily-co/daily-js';
import {
  DailyAudio,
  DailyProvider,
  DailyVideo,
  useDaily,
  useDailyError,
  useLocalSessionId,
  useMeetingState,
  useParticipant,
  useParticipantIds,
  useScreenShare,
} from '@daily-co/daily-react';
import { AlertTriangle, LoaderCircle, Mic, MicOff, MonitorUp, PhoneOff, Video, VideoOff } from 'lucide-react';

interface DailyMeetingProps {
  url: string;
  token: string;
  displayName: string;
  onLeave: () => void;
}

export function DailyMeeting(props: DailyMeetingProps) {
  const [callObject, setCallObject] = useState<DailyCall | null>(null);
  const [callObjectError, setCallObjectError] = useState('');

  useEffect(() => {
    let active = true;
    let call: DailyCall | null = null;
    void Promise.resolve().then(() => DailyIframe.createCallObject({
      url: props.url,
      token: props.token,
    })).then((createdCall) => {
      if (!active) {
        void createdCall.destroy();
        return;
      }
      call = createdCall;
      setCallObject(createdCall);
    }).catch(() => {
      if (active) {
        setCallObjectError('This browser could not initialize Daily video. Try a current version of Chrome, Edge, or Firefox.');
      }
    });
    return () => {
      active = false;
      if (call && !call.isDestroyed()) {
        void call.destroy().catch((error: unknown) => console.error('Could not clean up the Daily call.', error));
      }
    };
  }, [props.token, props.url]);

  if (callObjectError) {
    return <div className="daily-call-message" role="alert"><AlertTriangle size={20} /><span>{callObjectError}</span></div>;
  }
  if (!callObject) {
    return <div className="daily-call-message" role="status"><LoaderCircle className="daily-spinner" size={22} /><span>Preparing your secure video room…</span></div>;
  }

  return (
    <DailyProvider callObject={callObject}>
      <DailyCallExperience {...props} />
    </DailyProvider>
  );
}

function DailyCallExperience({ url, token, displayName, onLeave }: DailyMeetingProps) {
  const call = useDaily();
  const meetingState = useMeetingState();
  const { meetingError, nonFatalError } = useDailyError();
  const localSessionId = useLocalSessionId();
  const remoteParticipantIds = useParticipantIds({ filter: 'remote', sort: 'joined_at' });
  const screenParticipantIds = useParticipantIds({ filter: 'screen', sort: 'joined_at' });
  const [micEnabled, setMicEnabled] = useState(true);
  const [cameraEnabled, setCameraEnabled] = useState(true);
  const [controlError, setControlError] = useState('');
  const [joiningError, setJoiningError] = useState('');
  const [leaving, setLeaving] = useState(false);
  const onScreenShareError = useCallback((event: { errorMsg: string }) => {
    setControlError(event.errorMsg || 'Could not start screen sharing.');
  }, []);
  const { isSharingScreen, startScreenShare, stopScreenShare } = useScreenShare({
    onError: onScreenShareError,
  });

  useEffect(() => {
    if (!call) return;
    let active = true;
    void call.join({
      url,
      token,
      userName: displayName,
      startAudioOff: false,
      startVideoOff: false,
    }).catch((error: unknown) => {
      if (active) {
        setJoiningError(error instanceof Error ? error.message : 'Could not join the Daily meeting.');
      }
    });
    return () => {
      active = false;
      if (call.meetingState() !== 'new' && call.meetingState() !== 'left-meeting' && !call.isDestroyed()) {
        void call.leave().catch((error: unknown) => console.error('Could not leave the Daily call cleanly.', error));
      }
    };
  }, [call, displayName, token, url]);

  const fatalMessage = joiningError || meetingError?.errorMsg || '';
  const connected = meetingState === 'joined-meeting';
  const disconnected = meetingState === 'left-meeting' || meetingState === 'error' || Boolean(fatalMessage);
  const participantIds = [localSessionId, ...remoteParticipantIds].filter(Boolean);

  const toggleMicrophone = () => {
    if (!call || !connected) return;
    try {
      const enabled = !call.localAudio();
      call.setLocalAudio(enabled);
      setMicEnabled(enabled);
      setControlError('');
    } catch (error) {
      setControlError(error instanceof Error ? error.message : 'Could not change the microphone setting.');
    }
  };

  const toggleCamera = () => {
    if (!call || !connected) return;
    try {
      const enabled = !call.localVideo();
      call.setLocalVideo(enabled);
      setCameraEnabled(enabled);
      setControlError('');
    } catch (error) {
      setControlError(error instanceof Error ? error.message : 'Could not change the camera setting.');
    }
  };

  const toggleScreenShare = () => {
    if (!connected) return;
    setControlError('');
    try {
      if (isSharingScreen) stopScreenShare();
      else startScreenShare();
    } catch (error) {
      setControlError(error instanceof Error ? error.message : 'Could not change screen sharing.');
    }
  };

  const leaveMeeting = async () => {
    if (!call) return;
    setLeaving(true);
    try {
      if (call.meetingState() !== 'left-meeting') await call.leave();
      onLeave();
    } catch (error) {
      setLeaving(false);
      setControlError(error instanceof Error ? error.message : 'Could not leave the meeting.');
    }
  };

  const stateLabel = connected
    ? 'Connected'
    : disconnected
      ? 'Disconnected'
      : meetingState === 'joining-meeting'
        ? 'Joining meeting…'
        : 'Connecting to Daily…';

  return (
    <section className="daily-call">
      <DailyAudio />
      <div className="daily-call-topbar">
        <span className={'daily-connection-state' + (connected ? ' connected' : disconnected ? ' disconnected' : '')}>
          {!connected && !disconnected && <LoaderCircle className="daily-spinner" size={14} />}
          {stateLabel}
        </span>
        <span className="daily-participant-count">{participantIds.length} {participantIds.length === 1 ? 'participant' : 'participants'}</span>
      </div>

      {disconnected ? (
        <div className="daily-call-message" role="alert">
          <AlertTriangle size={20} />
          <span>{fatalMessage || 'You are disconnected from this meeting.'}</span>
          <button className="btn secondary" onClick={() => void leaveMeeting()} disabled={leaving}>Return to sessions</button>
        </div>
      ) : (
        <>
          <div className="daily-call-stage">
            {screenParticipantIds.map((id) => <DailyParticipantTile key={`screen-${id}`} sessionId={id} screen />)}
            {participantIds.length > 0
              ? participantIds.map((id) => <DailyParticipantTile key={id} sessionId={id} />)
              : <div className="daily-call-message"><LoaderCircle className="daily-spinner" size={22} /><span>Waiting for your camera and microphone…</span></div>}
          </div>
          {nonFatalError?.errorMsg && <p className="daily-call-warning" role="status">{nonFatalError.errorMsg}</p>}
          {controlError && <p className="daily-call-warning" role="alert">{controlError}</p>}
          <div className="daily-call-controls" aria-label="Meeting controls">
            <button className={'daily-control' + (!micEnabled ? ' muted' : '')} onClick={toggleMicrophone} disabled={!connected} aria-label={micEnabled ? 'Mute microphone' : 'Unmute microphone'}>
              {micEnabled ? <Mic size={19} /> : <MicOff size={19} />}
              <span>{micEnabled ? 'Mute' : 'Unmute'}</span>
            </button>
            <button className={'daily-control' + (!cameraEnabled ? ' muted' : '')} onClick={toggleCamera} disabled={!connected} aria-label={cameraEnabled ? 'Turn camera off' : 'Turn camera on'}>
              {cameraEnabled ? <Video size={19} /> : <VideoOff size={19} />}
              <span>{cameraEnabled ? 'Camera' : 'Camera off'}</span>
            </button>
            <button className={'daily-control' + (isSharingScreen ? ' sharing' : '')} onClick={toggleScreenShare} disabled={!connected} aria-label={isSharingScreen ? 'Stop screen sharing' : 'Share screen'}>
              <MonitorUp size={19} />
              <span>{isSharingScreen ? 'Stop sharing' : 'Share screen'}</span>
            </button>
            <button className="daily-control leave" onClick={() => void leaveMeeting()} disabled={leaving}>
              <PhoneOff size={19} />
              <span>{leaving ? 'Leaving…' : 'Leave call'}</span>
            </button>
          </div>
        </>
      )}
    </section>
  );
}

function DailyParticipantTile({ sessionId, screen = false }: { sessionId: string; screen?: boolean }) {
  const participant = useParticipant(sessionId);
  const name = participant?.user_name || (participant?.local ? 'You' : 'Session participant');
  const videoOn = screen
    ? participant?.tracks.screenVideo.state === 'playable'
    : participant?.tracks.video.state === 'playable';
  const audioOn = participant?.tracks.audio.state === 'playable';

  return (
    <article className={'daily-participant-tile' + (screen ? ' screen-share' : '')}>
      {videoOn ? (
        <DailyVideo
          sessionId={sessionId}
          type={screen ? 'screenVideo' : 'video'}
          fit={screen ? 'contain' : 'cover'}
          automirror={!screen && Boolean(participant?.local)}
          muted={Boolean(participant?.local)}
        />
      ) : (
        <div className="daily-participant-placeholder" aria-label={`${name} camera is off`}>
          <span>{name.trim().slice(0, 1).toUpperCase() || 'S'}</span>
        </div>
      )}
      <div className="daily-participant-caption">
        <span>{name}{participant?.local ? ' (You)' : ''}</span>
        {!screen && (audioOn ? <Mic size={14} aria-label="Microphone on" /> : <MicOff size={14} aria-label="Microphone off" />)}
      </div>
    </article>
  );
}
