import { exploreService } from './services/exploreService';
import type { MatchResult, Profile, WorkspaceData } from './types/database';

export const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => s[0])
    .join('')
    .toUpperCase() || 'S';

export const nameOf = (data: WorkspaceData, id: string) =>
  data.profiles.find((p) => p.id === id)?.full_name || 'SkillSwap member';

export const formatDate = (v: string, options: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }) =>
  new Intl.DateTimeFormat('en-US', options).format(new Date(v));

export const hours = (minutes: number) => Number((minutes / 60).toFixed(1));

export const completion = (p: Profile) =>
  Math.round(
    [
      p.full_name,
      p.headline,
      p.bio,
      p.education,
      p.interests,
      p.languages,
      p.availability,
      p.location,
      p.avatar_url,
      p.onboarded,
    ].filter(Boolean).length * 10
  );

export function matches(data: WorkspaceData): MatchResult[] {
  return exploreService.computeMatches(data.viewer, data.profiles, data.userSkills, data.ratingsByUser);
}
