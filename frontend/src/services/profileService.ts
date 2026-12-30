import { supabase } from '../lib/supabase';
import type { Profile } from '../types/database';

export interface UpdateProfileInput {
  full_name: string;
  headline: string;
  bio: string;
  education: string;
  interests: string;
  languages: string;
  availability: string;
  location: string;
  onboarded?: boolean;
  avatar_url?: string;
}

export const profileService = {
  async getOrCreateProfile(userId: string, email = '', fallbackName = 'SkillSwap Member'): Promise<Profile> {
    const { data: existing, error: fetchError } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    if (fetchError) throw fetchError;
    if (existing) return existing as Profile;

    const { data: created, error: insertError } = await supabase
      .from('profiles')
      .upsert(
        {
          id: userId,
          full_name: fallbackName.trim() || 'SkillSwap Member',
          email,
        },
        { onConflict: 'id' }
      )
      .select('*')
      .single();

    if (insertError) throw insertError;
    return created as Profile;
  },

  async updateProfile(userId: string, input: UpdateProfileInput): Promise<Profile> {
    const fullName = input.full_name.trim().slice(0, 60);
    if (!fullName) {
      throw new Error('Full name is required.');
    }

    const payload: Record<string, unknown> = {
      full_name: fullName,
      headline: input.headline.trim().slice(0, 100),
      bio: input.bio.trim().slice(0, 1500),
      education: input.education.trim().slice(0, 180),
      interests: input.interests.trim().slice(0, 240),
      languages: input.languages.trim().slice(0, 160),
      availability: input.availability.trim().slice(0, 300),
      location: input.location.trim().slice(0, 100),
      onboarded: input.onboarded ?? true,
    };

    if (input.avatar_url !== undefined) {
      payload.avatar_url = input.avatar_url;
    }

    const { data, error } = await supabase
      .from('profiles')
      .update(payload)
      .eq('id', userId)
      .select('*')
      .single();

    if (error) throw error;
    return data as Profile;
  },

  async uploadAvatar(userId: string, file: File): Promise<string> {
    const maxBytes = 2 * 1024 * 1024; // 2 MB
    if (file.size > maxBytes) {
      throw new Error('Profile picture must be smaller than 2 MB.');
    }
    if (!file.type.startsWith('image/')) {
      throw new Error('Please upload a valid image file (PNG, JPG, WebP).');
    }

    const ext = (file.name.split('.').pop() || 'png').toLowerCase().replace(/[^a-z0-9]/g, '');
    const filePath = `${userId}/avatar-${Date.now()}.${ext || 'png'}`;

    const { error: uploadError } = await supabase.storage
      .from('avatars')
      .upload(filePath, file, {
        cacheControl: '3600',
        upsert: true,
      });

    if (uploadError) throw uploadError;

    const { data: publicUrlData } = supabase.storage.from('avatars').getPublicUrl(filePath);
    const publicUrl = publicUrlData.publicUrl;

    const { error: updateError } = await supabase
      .from('profiles')
      .update({ avatar_url: publicUrl })
      .eq('id', userId);

    if (updateError) throw updateError;
    return publicUrl;
  },

  async listActiveProfiles(): Promise<Profile[]> {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('status', 'active')
      .order('full_name', { ascending: true })
      .limit(300);

    if (error) throw error;
    return (data ?? []) as Profile[];
  },
};
