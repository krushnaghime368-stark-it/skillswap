import { supabase } from '../lib/supabase';
import { apiUrl } from './api';
import type { LearningPlaylist, LearningResource, LessonProgress } from '../types/database';

const bucket = 'learning-materials';
const SIGNED_URL_TTL_SECONDS = 600; // 10 minutes
export const learningMaterialMaxBytes = 50 * 1024 * 1024; // 50 MB for videos
export const learningDocumentMaxBytes = 25 * 1024 * 1024; // 25 MB for PDFs/images

const fileTypes: Record<string, { category: 'videos' | 'documents' | 'images'; mime: string; maxBytes: number }> = {
  mp4: { category: 'videos', mime: 'video/mp4', maxBytes: learningMaterialMaxBytes },
  webm: { category: 'videos', mime: 'video/webm', maxBytes: learningMaterialMaxBytes },
  mov: { category: 'videos', mime: 'video/quicktime', maxBytes: learningMaterialMaxBytes },
  pdf: { category: 'documents', mime: 'application/pdf', maxBytes: learningDocumentMaxBytes },
  jpg: { category: 'images', mime: 'image/jpeg', maxBytes: learningDocumentMaxBytes },
  jpeg: { category: 'images', mime: 'image/jpeg', maxBytes: learningDocumentMaxBytes },
  png: { category: 'images', mime: 'image/png', maxBytes: learningDocumentMaxBytes },
  webp: { category: 'images', mime: 'image/webp', maxBytes: learningDocumentMaxBytes },
};

export const acceptedFileExtensions = '.mp4,.webm,.mov,.pdf,.jpg,.jpeg,.png,.webp';
export const acceptedFileMimes =
  'video/mp4,video/webm,video/quicktime,application/pdf,image/jpeg,image/png,image/webp,.mp4,.webm,.mov,.pdf,.jpg,.jpeg,.png,.webp';

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatDuration(seconds?: number | null): string {
  if (!seconds || !Number.isFinite(seconds) || seconds <= 0) return '';
  const total = Math.round(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function getResourceCategory(fileType: string): 'video' | 'pdf' | 'image' {
  if (fileType.startsWith('video/')) return 'video';
  if (fileType === 'application/pdf') return 'pdf';
  return 'image';
}

export function isSchemaMissingError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const e = error as { code?: string; message?: string };
  return (
    e.code === '42P01' ||
    e.code === '42703' ||
    e.code === 'PGRST205' ||
    e.code === 'PGRST204' ||
    Boolean(e.message && /does not exist|Could not find the table|column .* does not exist/i.test(e.message))
  );
}

export function getFileInfo(file: File) {
  const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
  const info = fileTypes[extension];
  if (!info) {
    throw new Error('Choose an MP4, WebM, MOV video, PDF document, or JPG, PNG, WEBP image.');
  }
  const normalizedType = (file.type || '').toLowerCase();
  const mimeAllowed =
    !normalizedType ||
    normalizedType === info.mime ||
    normalizedType === 'application/octet-stream' ||
    (extension === 'jpg' && normalizedType === 'image/jpg') ||
    (extension === 'mov' && normalizedType === 'video/mov');
  if (!mimeAllowed) {
    throw new Error(`The selected file type (${file.type}) does not match its .${extension} extension.`);
  }
  if (file.size < 1 || file.size > info.maxBytes) {
    const limitLabel = info.maxBytes === learningMaterialMaxBytes ? '50 MB' : '25 MB';
    throw new Error(`This ${info.category === 'videos' ? 'video' : 'file'} must be between 1 byte and ${limitLabel}.`);
  }
  return info;
}

export async function extractVideoDuration(file: File): Promise<number | null> {
  if (!file.type.startsWith('video/') && !/\.(mp4|webm|mov)$/i.test(file.name)) return null;
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';
    const cleanup = () => {
      video.removeAttribute('src');
      video.load();
      URL.revokeObjectURL(objectUrl);
    };
    const timer = window.setTimeout(() => {
      cleanup();
      resolve(null);
    }, 5000);
    video.onloadedmetadata = () => {
      window.clearTimeout(timer);
      const duration = Number.isFinite(video.duration) && video.duration > 0 ? Math.round(video.duration) : null;
      cleanup();
      resolve(duration);
    };
    video.onerror = () => {
      window.clearTimeout(timer);
      cleanup();
      resolve(null);
    };
    video.src = objectUrl;
  });
}

// Short-lived in-memory signed URL cache (refreshes 60s before expiration).
const signedUrlCache = new Map<string, { url: string; expiresAt: number }>();

function cacheKey(resourceKey: string, download: boolean) {
  return `${download ? 'dl' : 'view'}:${resourceKey}`;
}

async function requestSignedUrlFromBackend(
  resource: LearningResource,
  download: boolean,
  accessToken: string
): Promise<string | null> {
  try {
    const res = await fetch(apiUrl('/api/learning-resources'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        resourceId: resource.id,
        exchangeId: resource.exchange_id,
        download,
      }),
    });

    if (res.status === 404 || res.status === 405) {
      // Backend route not deployed yet in this environment; fall back to RLS-protected signed URL.
      return null;
    }

    if (!res.ok) {
      let msg = 'You are not authorized to open this private file.';
      try {
        const body = (await res.json()) as { error?: string };
        if (body.error) msg = body.error;
      } catch {
        // Keep generic message
      }
      if (res.status === 401 || res.status === 403) {
        throw new Error(msg);
      }
      return null;
    }

    const body = (await res.json()) as { signedUrl?: string };
    return body.signedUrl || null;
  } catch (err) {
    if (err instanceof Error && /authorized|permission|expired|accepted|belong/i.test(err.message)) {
      throw err;
    }
    return null;
  }
}

async function uploadWithProgress(
  path: string,
  file: File,
  mime: string,
  onProgress: (percent: number) => void
): Promise<void> {
  const {
    data: { session },
    error,
  } = await supabase.auth.getSession();
  if (error) throw error;
  if (!session) throw new Error('Sign in again to upload learning materials.');

  const projectUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const anonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY ||
    import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY) as string | undefined;
  if (!projectUrl || !anonKey) throw new Error('Supabase is not configured.');

  return new Promise((resolve, reject) => {
    const encodedPath = path.split('/').map(encodeURIComponent).join('/');
    const request = new XMLHttpRequest();
    request.open('POST', `${projectUrl}/storage/v1/object/${bucket}/${encodedPath}`);
    request.setRequestHeader('Authorization', `Bearer ${session.access_token}`);
    request.setRequestHeader('apikey', anonKey);
    request.setRequestHeader('Content-Type', mime);
    request.setRequestHeader('Cache-Control', '3600');
    request.setRequestHeader('x-upsert', 'false');
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        onProgress(Math.min(98, Math.round((event.loaded / event.total) * 100)));
      }
    };
    request.onerror = () => reject(new Error('Upload failed. Check your connection and try again.'));
    request.onabort = () => reject(new Error('Upload cancelled.'));
    request.onload = () => {
      if (request.status >= 200 && request.status < 300) {
        onProgress(100);
        resolve();
        return;
      }
      let message = 'Unable to upload this file.';
      try {
        const body = JSON.parse(request.responseText) as { message?: string; error?: string };
        message = body.message || body.error || message;
      } catch {
        // Keep fallback message
      }
      if (/bucket not found/i.test(message)) {
        message = 'The private `learning-materials` storage bucket is missing. Run migration 010 in Supabase SQL Editor.';
      } else if (/row-level security|policy|unauthorized/i.test(message)) {
        message = 'You do not have permission to upload to this exchange room. Ensure the exchange is accepted and migration 010 RLS policies are applied.';
      }
      reject(new Error(message));
    };
    request.send(file);
  });
}

export const learningResourceService = {
  // ---------------- Resources ----------------
  async listForUser(): Promise<LearningResource[]> {
    const { data, error } = await supabase
      .from('learning_resources')
      .select('*')
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true })
      .limit(500);

    if (error) {
      // Fallback if migration 010 sort_order column isn't added yet
      if (isSchemaMissingError(error)) {
        const fallback = await supabase
          .from('learning_resources')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(500);
        if (fallback.error) throw fallback.error;
        return (fallback.data ?? []) as LearningResource[];
      }
      throw error;
    }
    return (data ?? []) as LearningResource[];
  },

  async listForExchange(exchangeId: string): Promise<LearningResource[]> {
    const { data, error } = await supabase
      .from('learning_resources')
      .select('*')
      .eq('exchange_id', exchangeId)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true });

    if (error) {
      if (isSchemaMissingError(error)) {
        const fallback = await supabase
          .from('learning_resources')
          .select('*')
          .eq('exchange_id', exchangeId)
          .order('created_at', { ascending: false });
        if (fallback.error) throw fallback.error;
        return (fallback.data ?? []) as LearningResource[];
      }
      throw error;
    }
    return (data ?? []) as LearningResource[];
  },

  async upload(
    exchangeId: string,
    userId: string,
    file: File,
    onProgress: (percent: number) => void = () => undefined,
    metadata?: {
      title?: string;
      description?: string;
      playlistId?: string | null;
      sortOrder?: number;
      durationSeconds?: number | null;
    }
  ): Promise<LearningResource> {
    if (!exchangeId) {
      throw new Error('Select an accepted skill exchange before uploading.');
    }

    const info = getFileInfo(file);
    const originalFilename = file.name.trim().slice(0, 200) || 'resource';
    const safeName = originalFilename.replace(/[^a-zA-Z0-9._-]+/g, '-').slice(-120) || 'resource';
    const filePath = `${exchangeId}/${info.category}/${crypto.randomUUID()}-${safeName}`;

    await uploadWithProgress(filePath, file, info.mime, onProgress);

    const title = (metadata?.title?.trim() || originalFilename).slice(0, 180) || safeName;
    const basePayload = {
      exchange_id: exchangeId,
      uploader_id: userId,
      title,
      description: (metadata?.description ?? '').trim().slice(0, 1000),
      file_path: filePath,
      file_type: info.mime,
      file_size: file.size,
    };

    const fullPayload = {
      ...basePayload,
      playlist_id: metadata?.playlistId ?? null,
      sort_order: metadata?.sortOrder ?? 0,
      duration_seconds: metadata?.durationSeconds ?? null,
      original_filename: originalFilename,
    };

    let { data, error } = await supabase.from('learning_resources').insert(fullPayload).select('*').single();

    // If migration 010 columns aren't applied yet, gracefully insert base columns.
    if (error && isSchemaMissingError(error)) {
      const retry = await supabase.from('learning_resources').insert(basePayload).select('*').single();
      data = retry.data;
      error = retry.error;
    }

    if (error) {
      await supabase.storage.from(bucket).remove([filePath]);
      throw error;
    }
    return data as LearningResource;
  },

  async updateResource(
    resourceId: string,
    patch: {
      title?: string;
      description?: string;
      playlist_id?: string | null;
      sort_order?: number;
      duration_seconds?: number | null;
    }
  ): Promise<LearningResource> {
    const cleanPatch: Record<string, unknown> = {};
    if (patch.title !== undefined) {
      const trimmed = patch.title.trim().slice(0, 180);
      if (!trimmed) throw new Error('Lesson title is required.');
      cleanPatch.title = trimmed;
    }
    if (patch.description !== undefined) cleanPatch.description = patch.description.trim().slice(0, 1000);
    if (patch.playlist_id !== undefined) cleanPatch.playlist_id = patch.playlist_id;
    if (patch.sort_order !== undefined) cleanPatch.sort_order = patch.sort_order;
    if (patch.duration_seconds !== undefined) cleanPatch.duration_seconds = patch.duration_seconds;

    const { data, error } = await supabase
      .from('learning_resources')
      .update(cleanPatch)
      .eq('id', resourceId)
      .select('*')
      .single();

    if (error) throw error;
    return data as LearningResource;
  },

  async reorderLessons(updates: Array<{ id: string; sort_order: number }>): Promise<void> {
    await Promise.all(
      updates.map((u) =>
        supabase.from('learning_resources').update({ sort_order: u.sort_order }).eq('id', u.id).then(({ error }) => {
          if (error) throw error;
        })
      )
    );
  },

  async createViewUrl(filePathOrResource: string | LearningResource, download = false): Promise<string> {
    const resource = typeof filePathOrResource === 'string' ? null : filePathOrResource;
    const filePath = typeof filePathOrResource === 'string' ? filePathOrResource : filePathOrResource.file_path;
    const key = cacheKey(resource?.id ?? filePath, download);

    const cached = signedUrlCache.get(key);
    if (cached && cached.expiresAt > Date.now() + 60_000) {
      return cached.url;
    }

    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session) {
      throw new Error('Sign in to access private learning materials.');
    }

    // Prefer backend authorization endpoint (verifies user, exchange status, room ownership, resource path).
    let signedUrl: string | null = null;
    if (resource) {
      signedUrl = await requestSignedUrlFromBackend(resource, download, session.access_token);
    }

    // Fallback to RLS-protected direct Supabase Storage signed URL for environments without backend route.
    if (!signedUrl) {
      const downloadName = resource?.original_filename || resource?.title || undefined;
      const { data, error } = await supabase.storage
        .from(bucket)
        .createSignedUrl(filePath, SIGNED_URL_TTL_SECONDS, download ? { download: downloadName || true } : undefined);
      if (error) {
        if (/not found/i.test(error.message)) {
          throw new Error('File not found in private storage. It may have been deleted or uploaded to a different bucket.');
        }
        throw new Error(error.message || 'Unable to open this private file.');
      }
      signedUrl = data.signedUrl;
    }

    signedUrlCache.set(key, {
      url: signedUrl,
      expiresAt: Date.now() + SIGNED_URL_TTL_SECONDS * 1000,
    });
    return signedUrl;
  },

  async downloadFile(resource: LearningResource): Promise<void> {
    const signedUrl = await this.createViewUrl(resource, true);
    const link = document.createElement('a');
    link.href = signedUrl;
    link.download = resource.original_filename || resource.title;
    link.rel = 'noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  },

  async remove(resource: LearningResource): Promise<void> {
    // Delete database row first so we never keep a dangling broken reference.
    const { error: rowError } = await supabase.from('learning_resources').delete().eq('id', resource.id);
    if (rowError) throw rowError;

    // Best-effort remove storage object.
    const { error: storageError } = await supabase.storage.from(bucket).remove([resource.file_path]);
    if (storageError && !/not found/i.test(storageError.message)) {
      console.warn('Storage object removal warning:', storageError.message);
    }

    signedUrlCache.delete(cacheKey(resource.id, false));
    signedUrlCache.delete(cacheKey(resource.id, true));
    signedUrlCache.delete(cacheKey(resource.file_path, false));
    signedUrlCache.delete(cacheKey(resource.file_path, true));
  },

  // ---------------- Playlists ----------------
  async listPlaylistsForExchange(exchangeId: string): Promise<{ playlists: LearningPlaylist[]; schemaReady: boolean }> {
    const { data, error } = await supabase
      .from('learning_playlists')
      .select('*')
      .eq('exchange_id', exchangeId)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true });

    if (error) {
      if (isSchemaMissingError(error)) return { playlists: [], schemaReady: false };
      throw error;
    }
    return { playlists: (data ?? []) as LearningPlaylist[], schemaReady: true };
  },

  async createPlaylist(
    exchangeId: string,
    userId: string,
    input: { title: string; description?: string; sortOrder?: number }
  ): Promise<LearningPlaylist> {
    const title = input.title.trim().slice(0, 120);
    if (!title) throw new Error('Enter a playlist title.');
    const { data, error } = await supabase
      .from('learning_playlists')
      .insert({
        exchange_id: exchangeId,
        created_by: userId,
        title,
        description: (input.description ?? '').trim().slice(0, 1000),
        sort_order: input.sortOrder ?? 0,
      })
      .select('*')
      .single();

    if (error) {
      if (isSchemaMissingError(error)) {
        throw new Error('Playlists table is not created yet. Run migration 010_learning_room_lms.sql in Supabase SQL Editor.');
      }
      throw error;
    }
    return data as LearningPlaylist;
  },

  async updatePlaylist(
    playlistId: string,
    patch: { title?: string; description?: string; sort_order?: number }
  ): Promise<LearningPlaylist> {
    const clean: Record<string, unknown> = {};
    if (patch.title !== undefined) {
      const trimmed = patch.title.trim().slice(0, 120);
      if (!trimmed) throw new Error('Playlist title is required.');
      clean.title = trimmed;
    }
    if (patch.description !== undefined) clean.description = patch.description.trim().slice(0, 1000);
    if (patch.sort_order !== undefined) clean.sort_order = patch.sort_order;

    const { data, error } = await supabase
      .from('learning_playlists')
      .update(clean)
      .eq('id', playlistId)
      .select('*')
      .single();
    if (error) throw error;
    return data as LearningPlaylist;
  },

  async deletePlaylist(playlistId: string): Promise<void> {
    const { error } = await supabase.from('learning_playlists').delete().eq('id', playlistId);
    if (error) throw error;
  },

  // ---------------- Per-User Lesson Progress ----------------
  async listProgressForExchange(exchangeId: string, userId: string): Promise<LessonProgress[]> {
    const { data, error } = await supabase
      .from('lesson_progress')
      .select('*')
      .eq('exchange_id', exchangeId)
      .eq('user_id', userId);

    if (error) {
      if (isSchemaMissingError(error)) return [];
      throw error;
    }
    return (data ?? []) as LessonProgress[];
  },

  async setLessonCompleted(
    resourceId: string,
    exchangeId: string,
    userId: string,
    completed: boolean
  ): Promise<void> {
    if (completed) {
      const { error } = await supabase.from('lesson_progress').upsert(
        {
          resource_id: resourceId,
          exchange_id: exchangeId,
          user_id: userId,
          completed: true,
          completed_at: new Date().toISOString(),
        },
        { onConflict: 'resource_id,user_id' }
      );
      if (error) {
        if (isSchemaMissingError(error)) {
          throw new Error('Lesson progress table is not created yet. Run migration 010_learning_room_lms.sql in Supabase SQL Editor.');
        }
        throw error;
      }
    } else {
      const { error } = await supabase
        .from('lesson_progress')
        .delete()
        .eq('resource_id', resourceId)
        .eq('user_id', userId);
      if (error && !isSchemaMissingError(error)) throw error;
    }
  },
};
