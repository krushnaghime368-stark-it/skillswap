import { supabase } from '../lib/supabase';
import type { LearningResource } from '../types/database';

const bucket = 'learning-materials';
// Keep uploads comfortably below the standard Supabase Free single-upload cap.
export const learningMaterialMaxBytes = 25 * 1024 * 1024;

const fileTypes: Record<string, { category: 'videos' | 'documents' | 'images'; mime: string }> = {
  mp4: { category: 'videos', mime: 'video/mp4' },
  webm: { category: 'videos', mime: 'video/webm' },
  mov: { category: 'videos', mime: 'video/quicktime' },
  pdf: { category: 'documents', mime: 'application/pdf' },
  jpg: { category: 'images', mime: 'image/jpeg' },
  jpeg: { category: 'images', mime: 'image/jpeg' },
  png: { category: 'images', mime: 'image/png' },
  webp: { category: 'images', mime: 'image/webp' },
};

function getFileInfo(file: File) {
  const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
  const info = fileTypes[extension];
  if (!info) throw new Error('Choose an MP4, WebM, MOV, PDF, JPG, PNG, or WEBP file.');
  if (file.type && file.type !== info.mime && !(extension === 'jpg' && file.type === 'image/jpg')) {
    throw new Error('The selected file type does not match its extension.');
  }
  if (file.size < 1 || file.size > learningMaterialMaxBytes) {
    throw new Error('Files must be between 1 byte and 25 MB.');
  }
  return info;
}

async function uploadWithProgress(path: string, file: File, mime: string, onProgress: (percent: number) => void): Promise<void> {
  const { data: { session }, error } = await supabase.auth.getSession();
  if (error) throw error;
  if (!session) throw new Error('Sign in again to upload learning materials.');
  const projectUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const anonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY) as string | undefined;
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
      if (event.lengthComputable) onProgress(Math.min(99, Math.round((event.loaded / event.total) * 100)));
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
      } catch { /* Keep the user-facing fallback for non-JSON responses. */ }
      reject(new Error(message));
    };
    request.send(file);
  });
}

export const learningResourceService = {
  async listForUser(): Promise<LearningResource[]> {
    const { data, error } = await supabase
      .from('learning_resources')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(300);
    if (error) throw error;
    return (data ?? []) as LearningResource[];
  },

  async listForExchange(exchangeId: string): Promise<LearningResource[]> {
    const { data, error } = await supabase
      .from('learning_resources')
      .select('*')
      .eq('exchange_id', exchangeId)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return (data ?? []) as LearningResource[];
  },

  async upload(exchangeId: string, userId: string, file: File, onProgress: (percent: number) => void = () => undefined, metadata?: { title?: string; description?: string }): Promise<LearningResource> {
    const info = getFileInfo(file);
    const safeName = file.name.trim().replace(/[^a-zA-Z0-9._-]+/g, '-').slice(-120) || 'resource';
    const filePath = `${exchangeId}/${info.category}/${crypto.randomUUID()}-${safeName}`;
    await uploadWithProgress(filePath, file, info.mime, onProgress);

    const title = (metadata?.title?.trim() || file.name.trim()).slice(0, 180) || safeName;
    const { data, error } = await supabase
      .from('learning_resources')
      .insert({
        exchange_id: exchangeId,
        uploader_id: userId,
        title,
        description: (metadata?.description ?? '').trim().slice(0, 1000),
        file_path: filePath,
        file_type: info.mime,
        file_size: file.size,
      })
      .select('*')
      .single();

    if (error) {
      await supabase.storage.from(bucket).remove([filePath]);
      throw error;
    }
    return data as LearningResource;
  },

  async createViewUrl(filePath: string, download = false): Promise<string> {
    const { data, error } = await supabase.storage.from(bucket).createSignedUrl(filePath, 3600, download ? { download: true } : undefined);
    if (error) throw error;
    return data.signedUrl;
  },

  async remove(resource: LearningResource): Promise<void> {
    const { error: storageError } = await supabase.storage.from(bucket).remove([resource.file_path]);
    if (storageError) throw storageError;
    const { error: rowError } = await supabase.from('learning_resources').delete().eq('id', resource.id);
    if (rowError) throw rowError;
  },
};
