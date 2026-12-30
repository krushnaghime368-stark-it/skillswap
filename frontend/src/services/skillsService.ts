import { supabase } from '../lib/supabase';
import type { ProficiencyLevel, SkillCatalog, SkillDirection, UserSkillWithDetails } from '../types/database';

export interface SaveUserSkillInput {
  name: string;
  category: string;
  direction: SkillDirection;
  proficiency_level: ProficiencyLevel;
  description: string;
}

interface RawUserSkillRow {
  id: string;
  user_id: string;
  skill_id: string;
  direction: SkillDirection;
  proficiency_level: ProficiencyLevel;
  description: string;
  created_at: string;
  updated_at: string;
  skills: { name: string; category: string } | { name: string; category: string }[] | null;
}

function mapUserSkill(row: RawUserSkillRow): UserSkillWithDetails {
  const skillObj = Array.isArray(row.skills) ? row.skills[0] : row.skills;
  return {
    id: row.id,
    user_id: row.user_id,
    skill_id: row.skill_id,
    direction: row.direction,
    proficiency_level: row.proficiency_level,
    description: row.description,
    created_at: row.created_at,
    updated_at: row.updated_at,
    name: skillObj?.name ?? 'Unknown Skill',
    category: skillObj?.category ?? 'General',
  };
}

export const skillsService = {
  async listCatalog(): Promise<SkillCatalog[]> {
    const { data, error } = await supabase
      .from('skills')
      .select('*')
      .order('name', { ascending: true });

    if (error) throw error;
    return (data ?? []) as SkillCatalog[];
  },

  async listAllUserSkills(): Promise<UserSkillWithDetails[]> {
    const { data, error } = await supabase
      .from('user_skills')
      .select('id, user_id, skill_id, direction, proficiency_level, description, created_at, updated_at, skills(name, category)')
      .order('created_at', { ascending: false })
      .limit(1000);

    if (error) throw error;
    return ((data ?? []) as unknown as RawUserSkillRow[]).map(mapUserSkill);
  },

  async findOrCreateSkill(name: string, category: string): Promise<SkillCatalog> {
    const cleanName = name.trim().slice(0, 80);
    const cleanCategory = category.trim().slice(0, 50) || 'General';
    if (!cleanName) throw new Error('Skill name is required.');

    const { data: existing, error: findError } = await supabase
      .from('skills')
      .select('*')
      .ilike('name', cleanName)
      .limit(1)
      .maybeSingle();

    if (findError) throw findError;
    if (existing) return existing as SkillCatalog;

    const { data: inserted, error: insertError } = await supabase
      .from('skills')
      .insert({ name: cleanName, category: cleanCategory })
      .select('*')
      .single();

    if (insertError) {
      // Handle race condition if another user created it simultaneously
      if (insertError.code === '23505') {
        const { data: retry, error: retryErr } = await supabase
          .from('skills')
          .select('*')
          .ilike('name', cleanName)
          .single();
        if (retryErr) throw retryErr;
        return retry as SkillCatalog;
      }
      throw insertError;
    }

    return inserted as SkillCatalog;
  },

  async addUserSkill(userId: string, input: SaveUserSkillInput): Promise<UserSkillWithDetails> {
    const catalogSkill = await this.findOrCreateSkill(input.name, input.category);

    const { data, error } = await supabase
      .from('user_skills')
      .insert({
        user_id: userId,
        skill_id: catalogSkill.id,
        direction: input.direction,
        proficiency_level: input.proficiency_level,
        description: input.description.trim().slice(0, 900),
      })
      .select('id, user_id, skill_id, direction, proficiency_level, description, created_at, updated_at, skills(name, category)')
      .single();

    if (error) {
      if (error.code === '23505') {
        throw new Error(`You already listed ${catalogSkill.name} under ${input.direction === 'teach' ? 'teaching' : 'learning'}.`);
      }
      throw error;
    }

    return mapUserSkill(data as unknown as RawUserSkillRow);
  },

  async updateUserSkill(userId: string, userSkillId: string, input: SaveUserSkillInput): Promise<UserSkillWithDetails> {
    const catalogSkill = await this.findOrCreateSkill(input.name, input.category);

    const { data, error } = await supabase
      .from('user_skills')
      .update({
        skill_id: catalogSkill.id,
        direction: input.direction,
        proficiency_level: input.proficiency_level,
        description: input.description.trim().slice(0, 900),
      })
      .eq('id', userSkillId)
      .eq('user_id', userId)
      .select('id, user_id, skill_id, direction, proficiency_level, description, created_at, updated_at, skills(name, category)')
      .single();

    if (error) throw error;
    return mapUserSkill(data as unknown as RawUserSkillRow);
  },

  async removeUserSkill(userId: string, userSkillId: string): Promise<void> {
    const { error } = await supabase
      .from('user_skills')
      .delete()
      .eq('id', userSkillId)
      .eq('user_id', userId);

    if (error) throw error;
  },
};
