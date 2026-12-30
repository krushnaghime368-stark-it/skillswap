import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../auth';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { workspaceService } from '../services/workspaceService';
import type { WorkspaceData } from '../types/database';

export function useWorkspace() {
  const { user, ready } = useAuth();
  const [data, setData] = useState<WorkspaceData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchWorkspace = useCallback(async () => {
    if (!user || !isSupabaseConfigured) {
      return null;
    }
    const fallbackName =
      (user.user_metadata?.full_name as string | undefined) ||
      (user.user_metadata?.name as string | undefined) ||
      user.email?.split('@')[0] ||
      'SkillSwap Member';
    return workspaceService.loadWorkspace(user.id, user.email ?? '', fallbackName);
  }, [user]);

  const refresh = useCallback(async () => {
    try {
      const next = await fetchWorkspace();
      setData(next);
      setError('');
      return next;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to load workspace.';
      setError(msg);
      return null;
    } finally {
      setLoading(false);
    }
  }, [fetchWorkspace]);

  useEffect(() => {
    if (!ready) return;
    let active = true;
    fetchWorkspace()
      .then((next) => {
        if (!active) return;
        setData(next);
        setError('');
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load workspace.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [ready, fetchWorkspace]);

  // Realtime subscriptions for notifications, exchange_requests, and sessions
  useEffect(() => {
    if (!user || !isSupabaseConfigured) return;

    const channel = supabase
      .channel(`workspace-${user.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${user.id}` },
        () => void refresh()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'exchange_requests' },
        () => void refresh()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'sessions' },
        () => void refresh()
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [user, refresh]);

  return { data, loading, error, refresh };
}
