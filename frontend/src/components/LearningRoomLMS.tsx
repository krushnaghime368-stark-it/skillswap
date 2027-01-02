import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type FormEvent,
  type ReactNode,
} from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
  Download,
  ExternalLink,
  FileText,
  FolderPlus,
  Image as ImageIcon,
  Layers,
  LockKeyhole,
  MessageCircle,
  Pencil,
  Play,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  Video,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import {
  acceptedFileMimes,
  extractVideoDuration,
  formatDuration,
  formatFileSize,
  getFileInfo,
  getResourceCategory,
  learningResourceService,
} from '../services/learningResourceService';
import { notificationService } from '../services/notificationService';
import { Avatar, Empty, ErrorState, Heading, Loading, Modal, Pill } from '../ui';
import { formatDate } from '../model';
import type { Notify } from '../Shell';
import type {
  ExchangeRequest,
  LearningPlaylist,
  LearningResource,
  LessonProgress,
  WorkspaceData,
} from '../types/database';

type RoomTab = 'classes' | 'playlists' | 'pdfs' | 'images' | 'sessions';

interface LearningRoomLMSProps {
  data: WorkspaceData;
  refresh: () => Promise<WorkspaceData | null>;
  notify: Notify;
  headerAction?: ReactNode;
  sessionsContent?: ReactNode;
  initialTab?: RoomTab;
}

export function LearningRoomLMS({
  data,
  refresh,
  notify,
  headerAction,
  sessionsContent,
  initialTab = 'classes',
}: LearningRoomLMSProps) {
  const [params, setParams] = useSearchParams();
  const acceptedExchanges = useMemo(
    () => data.exchanges.filter((e) => e.status === 'accepted'),
    [data.exchanges]
  );

  const requestedExchangeId = params.get('exchange') || '';
  const selectedExchange: ExchangeRequest | undefined = useMemo(() => {
    if (requestedExchangeId) {
      return acceptedExchanges.find((e) => e.id === requestedExchangeId) || acceptedExchanges[0];
    }
    return acceptedExchanges[0];
  }, [acceptedExchanges, requestedExchangeId]);

  const exchangeId = selectedExchange?.id || '';
  const partnerId = selectedExchange
    ? selectedExchange.sender_id === data.viewer.id
      ? selectedExchange.receiver_id
      : selectedExchange.sender_id
    : '';
  const partner = data.profiles.find((p) => p.id === partnerId);

  const [tab, setTab] = useState<RoomTab>(() => {
    const paramTab = params.get('tab') as RoomTab | null;
    if (paramTab && ['classes', 'playlists', 'pdfs', 'images', 'sessions'].includes(paramTab)) {
      return paramTab;
    }
    if (params.get('session')) return 'sessions';
    return initialTab;
  });

  const [resources, setResources] = useState<LearningResource[]>([]);
  const [playlists, setPlaylists] = useState<LearningPlaylist[]>([]);
  const [progressRows, setProgressRows] = useState<LessonProgress[]>([]);
  const [schemaReady, setSchemaReady] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [activeLessonId, setActiveLessonId] = useState<string>('');
  const [expandedPlaylists, setExpandedPlaylists] = useState<Record<string, boolean>>({});
  const [previewResource, setPreviewResource] = useState<LearningResource | null>(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [previewError, setPreviewError] = useState('');
  const [previewLoading, setPreviewLoading] = useState(false);

  // Modals
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadDefaultPlaylistId, setUploadDefaultPlaylistId] = useState<string>('');
  const [playlistModal, setPlaylistModal] = useState<{ mode: 'create' | 'edit'; playlist?: LearningPlaylist } | null>(
    null
  );
  const [editResource, setEditResource] = useState<LearningResource | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ kind: 'resource' | 'playlist'; id: string; title: string; resource?: LearningResource } | null>(null);
  const [togglingProgressId, setTogglingProgressId] = useState('');

  const loadRoomData = useCallback(async () => {
    if (!exchangeId) {
      setResources([]);
      setPlaylists([]);
      setProgressRows([]);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const [resList, plResult, progList] = await Promise.all([
        learningResourceService.listForExchange(exchangeId),
        learningResourceService.listPlaylistsForExchange(exchangeId),
        learningResourceService.listProgressForExchange(exchangeId, data.viewer.id),
      ]);
      setResources(resList);
      setPlaylists(plResult.playlists);
      setSchemaReady(plResult.schemaReady);
      setProgressRows(progList);

      setExpandedPlaylists((prev) => {
        const next = { ...prev };
        for (const p of plResult.playlists) {
          if (next[p.id] === undefined) next[p.id] = true;
        }
        if (next.__unassigned === undefined) next.__unassigned = true;
        return next;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load learning room materials.');
    } finally {
      setLoading(false);
    }
  }, [exchangeId, data.viewer.id]);

  useEffect(() => {
    const id = queueMicrotask(() => {
      void loadRoomData();
    });
    return () => void id;
  }, [loadRoomData]);

  // Realtime sync scoped strictly to this accepted exchange room.
  useEffect(() => {
    if (!exchangeId) return;
    const channel = supabase
      .channel(`learning-room-${exchangeId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'learning_resources', filter: `exchange_id=eq.${exchangeId}` },
        () => void loadRoomData()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'learning_playlists', filter: `exchange_id=eq.${exchangeId}` },
        () => void loadRoomData()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'lesson_progress', filter: `exchange_id=eq.${exchangeId}` },
        () => void loadRoomData()
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [exchangeId, loadRoomData]);

  const completedSet = useMemo(() => {
    const s = new Set<string>();
    for (const row of progressRows) {
      if (row.completed) s.add(row.resource_id);
    }
    return s;
  }, [progressRows]);

  const videoResources = useMemo(
    () => resources.filter((r) => getResourceCategory(r.file_type) === 'video'),
    [resources]
  );
  const pdfResources = useMemo(
    () => resources.filter((r) => getResourceCategory(r.file_type) === 'pdf'),
    [resources]
  );
  const imageResources = useMemo(
    () => resources.filter((r) => getResourceCategory(r.file_type) === 'image'),
    [resources]
  );

  // Ordered playlist lessons (plus unassigned videos)
  const playlistGroups = useMemo(() => {
    const byOrder = (a: LearningResource, b: LearningResource) =>
      (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.created_at.localeCompare(b.created_at);

    const groups = playlists.map((pl) => {
      const items = resources.filter((r) => r.playlist_id === pl.id).sort(byOrder);
      const videos = items.filter((r) => getResourceCategory(r.file_type) === 'video');
      const done = items.filter((r) => completedSet.has(r.id)).length;
      const pct = items.length ? Math.round((done / items.length) * 100) : 0;
      return { playlist: pl, items, videos, done, pct };
    });

    const unassignedVideos = videoResources
      .filter((r) => !r.playlist_id || !playlists.some((p) => p.id === r.playlist_id))
      .sort(byOrder);

    return { groups, unassignedVideos };
  }, [playlists, resources, videoResources, completedSet]);

  const flatOrderedLessons = useMemo(() => {
    const out: LearningResource[] = [];
    for (const g of playlistGroups.groups) {
      out.push(...g.videos);
    }
    out.push(...playlistGroups.unassignedVideos);
    return out;
  }, [playlistGroups]);

  const activeLesson = useMemo(() => {
    if (activeLessonId) {
      const found = flatOrderedLessons.find((r) => r.id === activeLessonId);
      if (found) return found;
    }
    // Resume from first uncompleted lesson after the last completed one.
    const nextUncompleted = flatOrderedLessons.find((r) => !completedSet.has(r.id));
    return nextUncompleted || flatOrderedLessons[0] || null;
  }, [activeLessonId, flatOrderedLessons, completedSet]);

  const overallDone = flatOrderedLessons.filter((r) => completedSet.has(r.id)).length;
  const overallPct = flatOrderedLessons.length
    ? Math.round((overallDone / flatOrderedLessons.length) * 100)
    : 0;

  const activeIndex = activeLesson ? flatOrderedLessons.findIndex((r) => r.id === activeLesson.id) : -1;
  const prevLesson = activeIndex > 0 ? flatOrderedLessons[activeIndex - 1] : null;
  const nextLesson = activeIndex >= 0 && activeIndex < flatOrderedLessons.length - 1 ? flatOrderedLessons[activeIndex + 1] : null;

  function selectRoom(nextExchangeId: string) {
    setActiveLessonId('');
    setParams({ exchange: nextExchangeId, tab });
  }

  function changeTab(nextTab: RoomTab) {
    setTab(nextTab);
    if (exchangeId) {
      setParams({ exchange: exchangeId, tab: nextTab });
    }
  }

  function handleResumeLearning() {
    const nextUncompleted = flatOrderedLessons.find((r) => !completedSet.has(r.id)) || flatOrderedLessons[0];
    if (nextUncompleted) {
      setActiveLessonId(nextUncompleted.id);
      changeTab('classes');
    }
  }

  async function openPreviewModal(resource: LearningResource) {
    setPreviewResource(resource);
    setPreviewUrl('');
    setPreviewError('');
    setPreviewLoading(true);
    try {
      const url = await learningResourceService.createViewUrl(resource, false);
      setPreviewUrl(url);
    } catch (err) {
      setPreviewError(err instanceof Error ? err.message : 'Unable to open this private file.');
    } finally {
      setPreviewLoading(false);
    }
  }

  async function handleDownload(resource: LearningResource) {
    try {
      await learningResourceService.downloadFile(resource);
      notify(`Downloading ${resource.original_filename || resource.title}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to download this file.');
    }
  }

  async function toggleLessonComplete(resource: LearningResource) {
    if (!exchangeId || togglingProgressId === resource.id) return;
    const nextCompleted = !completedSet.has(resource.id);
    setTogglingProgressId(resource.id);
    try {
      await learningResourceService.setLessonCompleted(resource.id, exchangeId, data.viewer.id, nextCompleted);
      setProgressRows((prev) => {
        const without = prev.filter((r) => r.resource_id !== resource.id);
        if (!nextCompleted) return without;
        return [
          ...without,
          {
            id: `local-${resource.id}`,
            resource_id: resource.id,
            exchange_id: exchangeId,
            user_id: data.viewer.id,
            completed: true,
            completed_at: new Date().toISOString(),
          },
        ];
      });
      notify(nextCompleted ? 'Lesson marked as completed.' : 'Lesson marked incomplete.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save progress.');
    } finally {
      setTogglingProgressId('');
    }
  }

  async function moveLessonOrder(list: LearningResource[], index: number, direction: -1 | 1) {
    const swapIdx = index + direction;
    if (swapIdx < 0 || swapIdx >= list.length) return;
    const reordered = [...list];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(swapIdx, 0, moved);
    const updates = reordered.map((item, i) => ({ id: item.id, sort_order: i }));
    try {
      await learningResourceService.reorderLessons(updates);
      await loadRoomData();
      notify('Lesson order updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reorder lessons.');
    }
  }

  async function handleDeleteConfirm() {
    if (!deleteTarget) return;
    try {
      if (deleteTarget.kind === 'resource' && deleteTarget.resource) {
        await learningResourceService.remove(deleteTarget.resource);
        if (activeLessonId === deleteTarget.id) setActiveLessonId('');
        if (previewResource?.id === deleteTarget.id) setPreviewResource(null);
        notify('Material removed.');
      } else if (deleteTarget.kind === 'playlist') {
        await learningResourceService.deletePlaylist(deleteTarget.id);
        notify('Playlist deleted. Its lessons are still available under Unassigned.');
      }
      setDeleteTarget(null);
      await loadRoomData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete item.');
    }
  }

  // No accepted exchange state
  if (!acceptedExchanges.length) {
    return (
      <>
        <Heading
          title="Learning Room"
          description="Private workspaces for accepted skill exchanges — share videos, playlists, PDF notes, and images."
          action={headerAction}
        />
        <section className="panel content-card lms-locked-state">
          <span className="lms-locked-icon">
            <LockKeyhole size={26} />
          </span>
          <h2>Private Learning Rooms unlock after acceptance</h2>
          <p>
            Once you and a partner accept a skill exchange request, you get a dedicated private room to organize
            playlists, upload recorded video lessons, share PDF notes, and track learning progress—even without a live meeting.
          </p>
          <div className="button-row">
            <Link className="btn primary" to="/exchanges">
              <Sparkles size={15} /> Review Exchange Requests
            </Link>
            <Link className="btn secondary" to="/matches">
              Find a Learning Partner
            </Link>
          </div>
        </section>
      </>
    );
  }

  const uploaderName = (id: string) =>
    data.profiles.find((p) => p.id === id)?.full_name ?? 'Exchange participant';

  return (
    <div className="lms-shell">
      <Heading
        title="Learning Room"
        description="Private exchange library for recorded classes, playlists, PDF notes, and images."
        action={
          <div className="button-row lms-header-actions">
            <button
              className="btn secondary"
              onClick={() => setPlaylistModal({ mode: 'create' })}
              disabled={!schemaReady}
              title={schemaReady ? 'Create a new course or playlist' : 'Run migration 010 to enable playlists'}
            >
              <FolderPlus size={15} /> New playlist
            </button>
            <button
              className="btn primary"
              onClick={() => {
                setUploadDefaultPlaylistId('');
                setUploadOpen(true);
              }}
            >
              <Upload size={15} /> Upload material
            </button>
            {headerAction}
          </div>
        }
      />

      {/* Room Switcher Bar */}
      <section className="panel lms-room-bar" aria-label="Private exchange room selector">
        <div className="lms-room-identity">
          <span className="lms-privacy-badge">
            <LockKeyhole size={12} /> Private Room
          </span>
          <Avatar person={partner} size={38} />
          <div className="lms-room-meta">
            <strong>
              {selectedExchange?.offered_skill_name} ↔ {selectedExchange?.wanted_skill_name}
            </strong>
            <small>
              With {partner?.full_name ?? 'SkillSwap partner'} · Isolated to you two only
            </small>
          </div>
        </div>

        <div className="lms-room-controls">
          {acceptedExchanges.length > 1 && (
            <select
              aria-label="Switch private learning room"
              value={exchangeId}
              onChange={(e) => selectRoom(e.target.value)}
            >
              {acceptedExchanges.map((ex) => {
                const other = data.profiles.find(
                  (p) => p.id === (ex.sender_id === data.viewer.id ? ex.receiver_id : ex.sender_id)
                );
                return (
                  <option key={ex.id} value={ex.id}>
                    {ex.offered_skill_name} ↔ {ex.wanted_skill_name} ({other?.full_name ?? 'Partner'})
                  </option>
                );
              })}
            </select>
          )}
          <Link className="btn secondary" to={`/messages?partner=${encodeURIComponent(partnerId)}`}>
            <MessageCircle size={14} /> Message
          </Link>
        </div>
      </section>

      {/* Course Progress Banner */}
      <section className="panel lms-progress-banner">
        <div className="lms-progress-stats">
          <div>
            <small>Course progress</small>
            <strong>
              {overallDone} / {flatOrderedLessons.length} lessons completed ({overallPct}%)
            </strong>
          </div>
          <div className="lms-counts">
            <span><Video size={13} /> {videoResources.length} videos</span>
            <span><Layers size={13} /> {playlists.length} playlists</span>
            <span><FileText size={13} /> {pdfResources.length} PDFs</span>
            <span><ImageIcon size={13} /> {imageResources.length} images</span>
          </div>
        </div>
        <div className="lms-progress-row">
          <div className="learning-progress-track">
            <i style={{ width: `${overallPct}%` }} />
          </div>
          {flatOrderedLessons.length > 0 && (
            <button className="btn secondary lms-resume-btn" onClick={handleResumeLearning}>
              <Play size={13} fill="currentColor" /> {overallDone > 0 && overallDone < flatOrderedLessons.length ? 'Resume learning' : 'Start learning'}
            </button>
          )}
        </div>
      </section>

      {!schemaReady && (
        <div className="lms-setup-notice" role="status">
          <LockKeyhole size={16} />
          <span>
            Playlists & per-user lesson progress require running{' '}
            <code>backend/supabase/migrations/010_learning_room_lms.sql</code> in Supabase SQL Editor.
            Uploading, private playback, and downloads still work.
          </span>
        </div>
      )}

      {/* LMS Section Navigation */}
      <div className="tabs lms-tabs" role="tablist" aria-label="Learning room sections">
        <button role="tab" aria-selected={tab === 'classes'} className={tab === 'classes' ? 'selected' : ''} onClick={() => changeTab('classes')}>
          <Video size={14} /> Recorded Classes ({videoResources.length})
        </button>
        <button role="tab" aria-selected={tab === 'playlists'} className={tab === 'playlists' ? 'selected' : ''} onClick={() => changeTab('playlists')}>
          <Layers size={14} /> Playlists ({playlists.length})
        </button>
        <button role="tab" aria-selected={tab === 'pdfs'} className={tab === 'pdfs' ? 'selected' : ''} onClick={() => changeTab('pdfs')}>
          <FileText size={14} /> PDF Notes ({pdfResources.length})
        </button>
        <button role="tab" aria-selected={tab === 'images'} className={tab === 'images' ? 'selected' : ''} onClick={() => changeTab('images')}>
          <ImageIcon size={14} /> Images ({imageResources.length})
        </button>
        {sessionsContent && (
          <button role="tab" aria-selected={tab === 'sessions'} className={tab === 'sessions' ? 'selected' : ''} onClick={() => changeTab('sessions')}>
            <BookOpen size={14} /> Live Sessions
          </button>
        )}
      </div>

      {error && <ErrorState error={error} retry={() => void loadRoomData()} />}

      {loading ? (
        <div className="panel content-card">
          <Loading label="Loading private learning room…" />
        </div>
      ) : (
        <>
          {/* TAB 1: RECORDED CLASSES */}
          {tab === 'classes' && (
            <div className="lms-player-layout">
              <div className="lms-player-main">
                {activeLesson ? (
                  <>
                    <section className="panel lms-video-card">
                      <SecureVideoPlayer
                        key={activeLesson.id}
                        resource={activeLesson}
                        onDurationDetected={async (dur) => {
                          if (!activeLesson.duration_seconds && dur > 0) {
                            setResources((prev) =>
                              prev.map((r) => (r.id === activeLesson.id ? { ...r, duration_seconds: dur } : r))
                            );
                          }
                        }}
                      />
                    </section>
                    <section className="panel content-card lms-lesson-detail">
                      <div className="panel-top">
                        <div>
                          <div className="lms-lesson-eyebrow">
                            <span>Lesson {String(activeIndex + 1).padStart(2, '0')}</span>
                            {activeLesson.duration_seconds ? (
                              <span>· {formatDuration(activeLesson.duration_seconds)}</span>
                            ) : null}
                            <span>· {formatFileSize(activeLesson.file_size)}</span>
                          </div>
                          <h2>{activeLesson.title}</h2>
                          <small className="muted">
                            Uploaded by {uploaderName(activeLesson.uploader_id)} · {formatDate(activeLesson.created_at)}
                          </small>
                        </div>
                        <button
                          className={`btn ${completedSet.has(activeLesson.id) ? 'secondary lms-done-btn' : 'primary'}`}
                          disabled={togglingProgressId === activeLesson.id}
                          onClick={() => void toggleLessonComplete(activeLesson)}
                        >
                          {completedSet.has(activeLesson.id) ? (
                            <><CheckCircle2 size={15} /> Completed</>
                          ) : (
                            <><Circle size={15} /> Mark completed</>
                          )}
                        </button>
                      </div>
                      {activeLesson.description && <p className="lms-lesson-desc">{activeLesson.description}</p>}
                      <div className="lms-lesson-actions">
                        <div className="button-row">
                          <button
                            className="btn secondary"
                            disabled={!prevLesson}
                            onClick={() => prevLesson && setActiveLessonId(prevLesson.id)}
                          >
                            <ArrowLeft size={14} /> Previous
                          </button>
                          <button
                            className="btn secondary"
                            disabled={!nextLesson}
                            onClick={() => nextLesson && setActiveLessonId(nextLesson.id)}
                          >
                            Next <ArrowRight size={14} />
                          </button>
                        </div>
                        <div className="button-row">
                          <button className="btn secondary" onClick={() => void handleDownload(activeLesson)}>
                            <Download size={14} /> Download
                          </button>
                          <button className="btn secondary" onClick={() => setEditResource(activeLesson)}>
                            <Pencil size={14} /> Edit
                          </button>
                          {activeLesson.uploader_id === data.viewer.id && (
                            <button
                              className="icon-btn danger-icon"
                              aria-label={`Delete ${activeLesson.title}`}
                              onClick={() =>
                                setDeleteTarget({
                                  kind: 'resource',
                                  id: activeLesson.id,
                                  title: activeLesson.title,
                                  resource: activeLesson,
                                })
                              }
                            >
                              <Trash2 size={15} />
                            </button>
                          )}
                        </div>
                      </div>
                    </section>
                  </>
                ) : (
                  <section className="panel lms-empty-player">
                    <Empty
                      title="No recorded classes yet"
                      detail="Upload an MP4, WebM, or MOV video lesson so your partner can learn anytime—no live meeting required."
                      action={
                        <button className="btn primary" onClick={() => setUploadOpen(true)}>
                          <Upload size={15} /> Upload first video lesson
                        </button>
                      }
                    />
                  </section>
                )}
              </div>

              {/* Right Sidebar: Playlists & Lesson Queue */}
              <aside className="panel content-card lms-playlist-sidebar">
                <div className="panel-top">
                  <div>
                    <h3>Course Content</h3>
                    <small className="muted">
                      {overallDone} of {flatOrderedLessons.length} completed
                    </small>
                  </div>
                  {schemaReady && (
                    <button
                      className="icon-btn"
                      aria-label="Create playlist"
                      title="Create playlist"
                      onClick={() => setPlaylistModal({ mode: 'create' })}
                    >
                      <FolderPlus size={16} />
                    </button>
                  )}
                </div>

                {playlistGroups.groups.map(({ playlist, videos, done, pct }) => {
                  const isOpen = expandedPlaylists[playlist.id] ?? true;
                  return (
                    <div className="lms-module" key={playlist.id}>
                      <div className="lms-module-head">
                        <button
                          className="lms-module-toggle"
                          onClick={() =>
                            setExpandedPlaylists((prev) => ({ ...prev, [playlist.id]: !isOpen }))
                          }
                        >
                          {isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                          <span>
                            <strong>{playlist.title}</strong>
                            <small>
                              {videos.length} lessons · {pct}%
                            </small>
                          </span>
                        </button>
                        <div className="lms-module-actions">
                          <button
                            className="icon-btn sm"
                            title="Add lesson to playlist"
                            onClick={() => {
                              setUploadDefaultPlaylistId(playlist.id);
                              setUploadOpen(true);
                            }}
                          >
                            <Plus size={13} />
                          </button>
                          <button
                            className="icon-btn sm"
                            title="Edit playlist"
                            onClick={() => setPlaylistModal({ mode: 'edit', playlist })}
                          >
                            <Pencil size={13} />
                          </button>
                          <button
                            className="icon-btn sm danger-icon"
                            title="Delete playlist"
                            onClick={() =>
                              setDeleteTarget({ kind: 'playlist', id: playlist.id, title: playlist.title })
                            }
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                      <div className="lms-mini-track">
                        <i style={{ width: `${pct}%` }} />
                      </div>
                      {isOpen && (
                        <div className="lms-module-list">
                          {videos.length ? (
                            videos.map((lesson, idx) => (
                              <LessonQueueItem
                                key={lesson.id}
                                lesson={lesson}
                                index={idx}
                                total={videos.length}
                                active={activeLesson?.id === lesson.id}
                                completed={completedSet.has(lesson.id)}
                                onSelect={() => setActiveLessonId(lesson.id)}
                                onToggleComplete={() => void toggleLessonComplete(lesson)}
                                onMoveUp={() => void moveLessonOrder(videos, idx, -1)}
                                onMoveDown={() => void moveLessonOrder(videos, idx, 1)}
                                canReorder={schemaReady}
                              />
                            ))
                          ) : (
                            <p className="lms-module-empty">
                              No video lessons in this playlist yet.
                              <button
                                className="text-btn"
                                onClick={() => {
                                  setUploadDefaultPlaylistId(playlist.id);
                                  setUploadOpen(true);
                                }}
                              >
                                Upload one
                              </button>
                            </p>
                          )}
                          {done > 0 && videos.length > 0 && (
                            <small className="lms-module-foot">
                              {done}/{videos.length} completed
                            </small>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}

                {playlistGroups.unassignedVideos.length > 0 && (
                  <div className="lms-module">
                    <div className="lms-module-head">
                      <button
                        className="lms-module-toggle"
                        onClick={() =>
                          setExpandedPlaylists((prev) => ({
                            ...prev,
                            __unassigned: !(prev.__unassigned ?? true),
                          }))
                        }
                      >
                        {(expandedPlaylists.__unassigned ?? true) ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                        <span>
                          <strong>Unassigned Lessons</strong>
                          <small>{playlistGroups.unassignedVideos.length} videos</small>
                        </span>
                      </button>
                    </div>
                    {(expandedPlaylists.__unassigned ?? true) && (
                      <div className="lms-module-list">
                        {playlistGroups.unassignedVideos.map((lesson, idx) => (
                          <LessonQueueItem
                            key={lesson.id}
                            lesson={lesson}
                            index={idx}
                            total={playlistGroups.unassignedVideos.length}
                            active={activeLesson?.id === lesson.id}
                            completed={completedSet.has(lesson.id)}
                            onSelect={() => setActiveLessonId(lesson.id)}
                            onToggleComplete={() => void toggleLessonComplete(lesson)}
                            onMoveUp={() => void moveLessonOrder(playlistGroups.unassignedVideos, idx, -1)}
                            onMoveDown={() => void moveLessonOrder(playlistGroups.unassignedVideos, idx, 1)}
                            canReorder={schemaReady}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {!playlistGroups.groups.length && !playlistGroups.unassignedVideos.length && (
                  <p className="muted" style={{ fontSize: 12 }}>
                    Create a playlist or upload a video lesson to build your course outline.
                  </p>
                )}
              </aside>
            </div>
          )}

          {/* TAB 2: PLAYLISTS & COURSES */}
          {tab === 'playlists' && (
            <section>
              {playlistGroups.groups.length ? (
                <div className="card-grid lms-playlist-grid">
                  {playlistGroups.groups.map(({ playlist, items, videos, done, pct }) => (
                    <article className="panel content-card lms-course-card" key={playlist.id}>
                      <div className="panel-top">
                        <span className="mini-icon mint">
                          <Layers size={18} />
                        </span>
                        <Pill tone={pct === 100 && items.length > 0 ? 'mint' : 'neutral'}>
                          {pct}% complete
                        </Pill>
                      </div>
                      <h2>{playlist.title}</h2>
                      <p>{playlist.description || 'Structured module for your accepted skill exchange.'}</p>
                      <small className="muted">
                        {videos.length} video{videos.length === 1 ? '' : 's'} · {items.length - videos.length} notes/files · {done}/{items.length} done
                      </small>
                      <div className="lms-mini-track" style={{ width: '100%' }}>
                        <i style={{ width: `${pct}%` }} />
                      </div>
                      <div className="button-row" style={{ width: '100%', justifyContent: 'space-between', marginTop: 'auto' }}>
                        <button
                          className="btn primary"
                          onClick={() => {
                            const firstUnfinished = videos.find((v) => !completedSet.has(v.id)) || videos[0];
                            if (firstUnfinished) setActiveLessonId(firstUnfinished.id);
                            setExpandedPlaylists((prev) => ({ ...prev, [playlist.id]: true }));
                            changeTab('classes');
                          }}
                        >
                          <Play size={13} fill="currentColor" /> Open
                        </button>
                        <div className="button-row compact">
                          <button
                            className="icon-btn"
                            title="Upload to playlist"
                            onClick={() => {
                              setUploadDefaultPlaylistId(playlist.id);
                              setUploadOpen(true);
                            }}
                          >
                            <Upload size={14} />
                          </button>
                          <button
                            className="icon-btn"
                            title="Edit playlist"
                            onClick={() => setPlaylistModal({ mode: 'edit', playlist })}
                          >
                            <Pencil size={14} />
                          </button>
                          <button
                            className="icon-btn danger-icon"
                            title="Delete playlist"
                            onClick={() => setDeleteTarget({ kind: 'playlist', id: playlist.id, title: playlist.title })}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <section className="panel">
                  <Empty
                    title="No playlists created yet"
                    detail="Group lessons into courses like AWS Fundamentals, Java Programming, or React Development."
                    action={
                      <button className="btn primary" onClick={() => setPlaylistModal({ mode: 'create' })} disabled={!schemaReady}>
                        <FolderPlus size={15} /> Create first playlist
                      </button>
                    }
                  />
                </section>
              )}
            </section>
          )}

          {/* TAB 3: PDF NOTES */}
          {tab === 'pdfs' && (
            <section>
              {pdfResources.length ? (
                <div className="lms-doc-list">
                  {pdfResources.map((doc) => (
                    <article className="panel resource-file-row lms-doc-row" key={doc.id}>
                      <span className="resource-file-icon lms-pdf-icon">
                        <FileText size={19} />
                      </span>
                      <div className="resource-file-info">
                        <strong>{doc.title}</strong>
                        <small>
                          {doc.original_filename || doc.title} · {formatFileSize(doc.file_size)}
                        </small>
                        <small>
                          Uploaded by {uploaderName(doc.uploader_id)} · {formatDate(doc.created_at)}
                        </small>
                        {doc.description && <small className="lms-doc-desc">{doc.description}</small>}
                      </div>
                      <div className="resource-file-actions">
                        <button
                          className="btn secondary"
                          onClick={() => void toggleLessonComplete(doc)}
                          title={completedSet.has(doc.id) ? 'Mark unread' : 'Mark read'}
                        >
                          {completedSet.has(doc.id) ? <CheckCircle2 size={14} /> : <Circle size={14} />}
                          {completedSet.has(doc.id) ? 'Read' : 'Mark read'}
                        </button>
                        <button className="btn primary" onClick={() => void openPreviewModal(doc)}>
                          <FileText size={14} /> Preview PDF
                        </button>
                        <button className="btn secondary" onClick={() => void handleDownload(doc)}>
                          <Download size={14} /> Download
                        </button>
                        <button className="icon-btn" title="Edit details" onClick={() => setEditResource(doc)}>
                          <Pencil size={14} />
                        </button>
                        {doc.uploader_id === data.viewer.id && (
                          <button
                            className="icon-btn danger-icon"
                            aria-label={`Delete ${doc.title}`}
                            onClick={() =>
                              setDeleteTarget({ kind: 'resource', id: doc.id, title: doc.title, resource: doc })
                            }
                          >
                            <Trash2 size={15} />
                          </button>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <section className="panel">
                  <Empty
                    title="No PDF notes shared yet"
                    detail="Upload lecture notes, study guides, or cheatsheets so your partner can preview and download them securely."
                    action={
                      <button className="btn primary" onClick={() => setUploadOpen(true)}>
                        <Upload size={15} /> Upload PDF notes
                      </button>
                    }
                  />
                </section>
              )}
            </section>
          )}

          {/* TAB 4: IMAGES & RESOURCES */}
          {tab === 'images' && (
            <section>
              {imageResources.length ? (
                <div className="card-grid lms-image-grid">
                  {imageResources.map((img) => (
                    <article className="panel lms-image-card" key={img.id}>
                      <button
                        type="button"
                        className="lms-image-thumb-btn"
                        onClick={() => void openPreviewModal(img)}
                        aria-label={`Preview ${img.title}`}
                      >
                        <SecureImageThumbnail resource={img} />
                      </button>
                      <div className="lms-image-body">
                        <strong>{img.title}</strong>
                        <small>
                          {uploaderName(img.uploader_id)} · {formatDate(img.created_at)} · {formatFileSize(img.file_size)}
                        </small>
                        {img.description && <p>{img.description}</p>}
                        <div className="button-row" style={{ marginTop: 8 }}>
                          <button className="btn secondary" onClick={() => void openPreviewModal(img)}>
                            Preview
                          </button>
                          <button className="btn secondary" onClick={() => void handleDownload(img)}>
                            <Download size={13} /> Download
                          </button>
                          {img.uploader_id === data.viewer.id && (
                            <button
                              className="icon-btn danger-icon"
                              aria-label={`Delete ${img.title}`}
                              onClick={() =>
                                setDeleteTarget({ kind: 'resource', id: img.id, title: img.title, resource: img })
                              }
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <section className="panel">
                  <Empty
                    title="No images shared yet"
                    detail="Upload whiteboard photos, diagrams, screenshots, or reference charts (JPG, PNG, WEBP)."
                    action={
                      <button className="btn primary" onClick={() => setUploadOpen(true)}>
                        <Upload size={15} /> Upload image
                      </button>
                    }
                  />
                </section>
              )}
            </section>
          )}

          {/* TAB 5: LIVE SESSIONS FALLBACK */}
          {tab === 'sessions' && sessionsContent && (
            <div className="lms-sessions-wrap">
              <div className="lms-setup-notice" role="note">
                <Video size={15} />
                <span>
                  Recorded video lessons, playlists, and PDF notes work completely independently—even if a live meeting
                  link isn’t available right now.
                </span>
              </div>
              {sessionsContent}
            </div>
          )}
        </>
      )}

      {/* PREVIEW MODAL (PDF / Image / Video) */}
      {previewResource && (
        <Modal
          title={previewResource.title}
          close={() => {
            setPreviewResource(null);
            setPreviewUrl('');
            setPreviewError('');
          }}
        >
          <div className="resource-preview-meta">
            {previewResource.file_type.split('/')[1]?.toUpperCase()} · {formatFileSize(previewResource.file_size)} ·
            Private signed link (expires in 10 min)
          </div>
          {previewLoading ? (
            <Loading label="Generating secure preview link…" />
          ) : previewError ? (
            <ErrorState error={previewError} retry={() => void openPreviewModal(previewResource)} />
          ) : previewUrl ? (
            <>
              {getResourceCategory(previewResource.file_type) === 'video' ? (
                <video className="resource-video-player" controls playsInline src={previewUrl} />
              ) : getResourceCategory(previewResource.file_type) === 'image' ? (
                <img className="resource-image-preview" src={previewUrl} alt={previewResource.title} />
              ) : (
                <iframe
                  className="resource-pdf-preview"
                  src={previewUrl}
                  title={`Preview ${previewResource.title}`}
                />
              )}
              <div className="button-row resource-preview-actions">
                <a className="btn secondary" href={previewUrl} target="_blank" rel="noreferrer">
                  <ExternalLink size={14} /> Open in new tab
                </a>
                <button className="btn primary" onClick={() => void handleDownload(previewResource)}>
                  <Download size={14} /> Download
                </button>
              </div>
            </>
          ) : null}
        </Modal>
      )}

      {/* UPLOAD MODAL */}
      {uploadOpen && selectedExchange && (
        <UploadMaterialModal
          exchange={selectedExchange}
          userId={data.viewer.id}
          userName={data.viewer.full_name}
          partnerId={partnerId}
          playlists={playlists}
          schemaReady={schemaReady}
          defaultPlaylistId={uploadDefaultPlaylistId}
          existingCount={resources.length}
          close={() => setUploadOpen(false)}
          onUploaded={async (uploaded) => {
            setUploadOpen(false);
            await Promise.all([loadRoomData(), refresh()]);
            const cat = getResourceCategory(uploaded.file_type);
            if (cat === 'video') {
              setActiveLessonId(uploaded.id);
              changeTab('classes');
            } else if (cat === 'pdf') {
              changeTab('pdfs');
            } else {
              changeTab('images');
            }
            notify('Learning material uploaded securely.');
          }}
        />
      )}

      {/* PLAYLIST CREATE / EDIT MODAL */}
      {playlistModal && selectedExchange && (
        <PlaylistFormModal
          mode={playlistModal.mode}
          playlist={playlistModal.playlist}
          exchangeId={selectedExchange.id}
          userId={data.viewer.id}
          nextOrder={playlists.length}
          close={() => setPlaylistModal(null)}
          onSaved={async () => {
            setPlaylistModal(null);
            await loadRoomData();
            notify(playlistModal.mode === 'create' ? 'Playlist created.' : 'Playlist updated.');
          }}
        />
      )}

      {/* EDIT RESOURCE MODAL */}
      {editResource && (
        <EditResourceModal
          resource={editResource}
          playlists={playlists}
          schemaReady={schemaReady}
          close={() => setEditResource(null)}
          onSaved={async () => {
            setEditResource(null);
            await loadRoomData();
            notify('Lesson details updated.');
          }}
        />
      )}

      {/* DELETE CONFIRM MODAL */}
      {deleteTarget && (
        <Modal
          title={deleteTarget.kind === 'playlist' ? 'Delete playlist?' : 'Remove learning material?'}
          close={() => setDeleteTarget(null)}
        >
          <p className="muted" style={{ marginBottom: 14 }}>
            {deleteTarget.kind === 'playlist'
              ? `Delete "${deleteTarget.title}"? Uploaded files inside it will remain in your room as unassigned.`
              : `Permanently delete "${deleteTarget.title}" from this private exchange room?`}
          </p>
          <div className="button-row" style={{ justifyContent: 'flex-end' }}>
            <button className="btn secondary" onClick={() => setDeleteTarget(null)}>
              Cancel
            </button>
            <button className="btn primary" onClick={() => void handleDeleteConfirm()}>
              {deleteTarget.kind === 'playlist' ? 'Delete playlist' : 'Delete material'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function LessonQueueItem({
  lesson,
  index,
  total,
  active,
  completed,
  onSelect,
  onToggleComplete,
  onMoveUp,
  onMoveDown,
  canReorder,
}: {
  lesson: LearningResource;
  index: number;
  total: number;
  active: boolean;
  completed: boolean;
  onSelect: () => void;
  onToggleComplete: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  canReorder: boolean;
}) {
  return (
    <div className={`lms-queue-item ${active ? 'active' : ''}`}>
      <button
        type="button"
        className={`lms-check-btn ${completed ? 'done' : ''}`}
        aria-label={completed ? `Mark ${lesson.title} incomplete` : `Mark ${lesson.title} complete`}
        onClick={onToggleComplete}
      >
        {completed ? <CheckCircle2 size={15} /> : <Circle size={15} />}
      </button>
      <button type="button" className="lms-queue-main" onClick={onSelect}>
        <span className="lms-queue-num">{String(index + 1).padStart(2, '0')}</span>
        <span className="lms-queue-text">
          <strong>{lesson.title}</strong>
          <small>
            {lesson.duration_seconds ? `${formatDuration(lesson.duration_seconds)} · ` : ''}
            {formatFileSize(lesson.file_size)}
          </small>
        </span>
      </button>
      {canReorder && total > 1 && (
        <div className="lms-reorder-btns">
          <button type="button" className="icon-btn xs" disabled={index === 0} onClick={onMoveUp} title="Move up">
            <ArrowUp size={11} />
          </button>
          <button type="button" className="icon-btn xs" disabled={index === total - 1} onClick={onMoveDown} title="Move down">
            <ArrowDown size={11} />
          </button>
        </div>
      )}
    </div>
  );
}

function SecureVideoPlayer({
  resource,
  onDurationDetected,
}: {
  resource: LearningResource;
  onDurationDetected?: (seconds: number) => void;
}) {
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let active = true;
    learningResourceService
      .createViewUrl(resource, false)
      .then((next) => {
        if (active) {
          setUrl(next);
          setError('');
        }
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to open this private video.');
        }
      });
    return () => {
      active = false;
    };
  }, [resource, retryKey]);

  if (error) {
    return (
      <div className="learning-player-empty">
        <ErrorState error={error} retry={() => setRetryKey((k) => k + 1)} />
      </div>
    );
  }
  if (!url) {
    return (
      <div className="learning-player-empty">
        <Loading label="Loading private video stream…" />
      </div>
    );
  }
  return (
    <video
      className="learning-video"
      controls
      playsInline
      preload="metadata"
      src={url}
      onLoadedMetadata={(e) => {
        const dur = e.currentTarget.duration;
        if (Number.isFinite(dur) && dur > 0) onDurationDetected?.(Math.round(dur));
      }}
      onError={() => {
        setError('Video playback failed. Your signed link may have expired or the video codec is unsupported.');
      }}
    >
      {resource.title}
    </video>
  );
}

function SecureImageThumbnail({ resource }: { resource: LearningResource }) {
  const [url, setUrl] = useState('');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    learningResourceService
      .createViewUrl(resource, false)
      .then((next) => {
        if (active) setUrl(next);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [resource]);

  if (failed) {
    return (
      <span className="lms-thumb-fallback">
        <ImageIcon size={22} />
        <small>Preview unavailable</small>
      </span>
    );
  }
  if (!url) {
    return <span className="lms-thumb-fallback skeleton-pulse" />;
  }
  return <img src={url} alt={resource.title} loading="lazy" />;
}

function UploadMaterialModal({
  exchange,
  userId,
  userName,
  partnerId,
  playlists,
  schemaReady,
  defaultPlaylistId,
  existingCount,
  close,
  onUploaded,
}: {
  exchange: ExchangeRequest;
  userId: string;
  userName: string;
  partnerId: string;
  playlists: LearningPlaylist[];
  schemaReady: boolean;
  defaultPlaylistId: string;
  existingCount: number;
  close: () => void;
  onUploaded: (resource: LearningResource) => Promise<void>;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [playlistId, setPlaylistId] = useState(defaultPlaylistId);
  const [creatingPlaylist, setCreatingPlaylist] = useState(false);
  const [newPlaylistTitle, setNewPlaylistTitle] = useState('');
  const [durationSeconds, setDurationSeconds] = useState<number | null>(null);
  const [progress, setProgress] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  async function pickFile(next: File | null) {
    setError('');
    setDurationSeconds(null);
    if (!next) {
      setFile(null);
      return;
    }
    try {
      getFileInfo(next);
      setFile(next);
      if (!title.trim()) {
        const cleanTitle = next.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim();
        setTitle(cleanTitle.slice(0, 180));
      }
      if (next.type.startsWith('video/') || /\.(mp4|webm|mov)$/i.test(next.name)) {
        const dur = await extractVideoDuration(next);
        setDurationSeconds(dur);
      }
    } catch (err) {
      setFile(null);
      setError(err instanceof Error ? err.message : 'Invalid file.');
    }
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragActive(false);
    const dropped = e.dataTransfer.files?.[0] || null;
    void pickFile(dropped);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!file || busy) return;
    setBusy(true);
    setProgress(0);
    setError('');

    try {
      let targetPlaylistId: string | null = playlistId || null;

      if (creatingPlaylist && newPlaylistTitle.trim() && schemaReady) {
        const created = await learningResourceService.createPlaylist(exchange.id, userId, {
          title: newPlaylistTitle.trim(),
          sortOrder: playlists.length,
        });
        targetPlaylistId = created.id;
      }

      const uploaded = await learningResourceService.upload(exchange.id, userId, file, setProgress, {
        title: title.trim() || file.name,
        description: description.trim(),
        playlistId: targetPlaylistId,
        sortOrder: existingCount,
        durationSeconds,
      });

      if (partnerId) {
        await notificationService.createNotification({
          userId: partnerId,
          type: 'session',
          title: 'New learning material',
          body: `${userName} uploaded "${uploaded.title}" to your private Learning Room.`,
          link: `/learning-room?exchange=${exchange.id}&tab=${getResourceCategory(uploaded.file_type) === 'video' ? 'classes' : getResourceCategory(uploaded.file_type) === 'pdf' ? 'pdfs' : 'images'}`,
        });
      }

      await onUploaded(uploaded);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title="Upload Learning Material" close={close}>
      <form className="form-stack" onSubmit={handleSubmit}>
        <p className="muted" style={{ fontSize: 12 }}>
          Private room: <strong>{exchange.offered_skill_name} ↔ {exchange.wanted_skill_name}</strong>
        </p>

        <div
          className={`lms-dropzone ${dragActive ? 'active' : ''} ${file ? 'has-file' : ''}`}
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click();
          }}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept={acceptedFileMimes}
            onChange={(e) => void pickFile(e.target.files?.[0] || null)}
            style={{ display: 'none' }}
          />
          {file ? (
            <>
              <CheckCircle2 size={22} />
              <strong>{file.name}</strong>
              <small>
                {formatFileSize(file.size)}
                {durationSeconds ? ` · ${formatDuration(durationSeconds)}` : ''} · Click to change
              </small>
            </>
          ) : (
            <>
              <Upload size={22} />
              <strong>Drop a video, PDF, or image here</strong>
              <small>MP4, WebM, MOV (max 50 MB) · PDF, JPG, PNG, WEBP (max 25 MB)</small>
            </>
          )}
        </div>

        <label>
          Lesson title
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            maxLength={180}
            placeholder="e.g. Intro to AWS EC2"
          />
        </label>

        <label>
          Description (optional)
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={2}
            maxLength={1000}
            placeholder="What should your partner focus on?"
          />
        </label>

        {schemaReady && (
          <div className="form-stack" style={{ gap: 6 }}>
            <div className="panel-top" style={{ alignItems: 'center' }}>
              <label style={{ fontSize: 13, fontWeight: 600 }}>Playlist / Course (optional)</label>
              <button
                type="button"
                className="text-btn"
                onClick={() => {
                  setCreatingPlaylist((v) => !v);
                  setPlaylistId('');
                }}
              >
                {creatingPlaylist ? 'Choose existing' : '+ Create new playlist'}
              </button>
            </div>
            {creatingPlaylist ? (
              <input
                value={newPlaylistTitle}
                onChange={(e) => setNewPlaylistTitle(e.target.value)}
                maxLength={120}
                placeholder="e.g. AWS Fundamentals"
                required
              />
            ) : (
              <select value={playlistId} onChange={(e) => setPlaylistId(e.target.value)}>
                <option value="">No playlist (unassigned)</option>
                {playlists.map((pl) => (
                  <option key={pl.id} value={pl.id}>
                    {pl.title}
                  </option>
                ))}
              </select>
            )}
          </div>
        )}

        {busy && (
          <div className="resource-progress" role="status">
            <span>Uploading securely… {progress}%</span>
            <progress max={100} value={progress} />
          </div>
        )}

        {error && <ErrorState error={error} />}

        <div className="button-row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn secondary" onClick={close} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className="btn primary" disabled={!file || busy}>
            <Upload size={14} /> {busy ? `Uploading ${progress}%…` : 'Upload material'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function PlaylistFormModal({
  mode,
  playlist,
  exchangeId,
  userId,
  nextOrder,
  close,
  onSaved,
}: {
  mode: 'create' | 'edit';
  playlist?: LearningPlaylist;
  exchangeId: string;
  userId: string;
  nextOrder: number;
  close: () => void;
  onSaved: () => Promise<void>;
}) {
  const [title, setTitle] = useState(playlist?.title ?? '');
  const [description, setDescription] = useState(playlist?.description ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (mode === 'create') {
        await learningResourceService.createPlaylist(exchangeId, userId, {
          title,
          description,
          sortOrder: nextOrder,
        });
      } else if (playlist) {
        await learningResourceService.updatePlaylist(playlist.id, { title, description });
      }
      await onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save playlist.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={mode === 'create' ? 'Create Playlist' : 'Edit Playlist'} close={close}>
      <form className="form-stack" onSubmit={handleSubmit}>
        <label>
          Playlist title
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            maxLength={120}
            placeholder="e.g. React Development"
          />
        </label>
        <label>
          Description (optional)
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            maxLength={1000}
            placeholder="Briefly describe what this course covers."
          />
        </label>
        {error && <ErrorState error={error} />}
        <div className="button-row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn secondary" onClick={close} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className="btn primary" disabled={busy || !title.trim()}>
            {busy ? 'Saving…' : mode === 'create' ? 'Create playlist' : 'Save changes'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function EditResourceModal({
  resource,
  playlists,
  schemaReady,
  close,
  onSaved,
}: {
  resource: LearningResource;
  playlists: LearningPlaylist[];
  schemaReady: boolean;
  close: () => void;
  onSaved: () => Promise<void>;
}) {
  const [title, setTitle] = useState(resource.title);
  const [description, setDescription] = useState(resource.description ?? '');
  const [playlistId, setPlaylistId] = useState(resource.playlist_id ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await learningResourceService.updateResource(resource.id, {
        title,
        description,
        ...(schemaReady ? { playlist_id: playlistId || null } : {}),
      });
      await onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update material.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title="Edit Lesson Details" close={close}>
      <form className="form-stack" onSubmit={handleSubmit}>
        <label>
          Title
          <input value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={180} />
        </label>
        <label>
          Description
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} maxLength={1000} />
        </label>
        {schemaReady && (
          <label>
            Playlist
            <select value={playlistId} onChange={(e) => setPlaylistId(e.target.value)}>
              <option value="">No playlist (unassigned)</option>
              {playlists.map((pl) => (
                <option key={pl.id} value={pl.id}>
                  {pl.title}
                </option>
              ))}
            </select>
          </label>
        )}
        {error && <ErrorState error={error} />}
        <div className="button-row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn secondary" onClick={close} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className="btn primary" disabled={busy || !title.trim()}>
            {busy ? 'Saving…' : 'Save changes'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
