import type { MatchResult, Profile, UserRatingSummary, UserSkillWithDetails } from '../types/database';

const normalizeSkill = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, '');

function hasAvailabilityOverlap(a: string, b: string): boolean {
  if (!a || !b) return false;
  const setA = new Set(a.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean));
  const listB = b.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  return listB.some((item) => setA.has(item));
}

export const exploreService = {
  computeMatches(
    viewer: Profile,
    profiles: Profile[],
    userSkills: UserSkillWithDetails[],
    ratingsByUser: Record<string, UserRatingSummary>
  ): MatchResult[] {
    const viewerSkills = userSkills.filter((s) => s.user_id === viewer.id);
    const viewerTeach = viewerSkills.filter((s) => s.direction === 'teach');
    const viewerLearn = viewerSkills.filter((s) => s.direction === 'learn');

    return profiles
      .filter((person) => person.id !== viewer.id)
      .flatMap((person) => {
        const theirSkills = userSkills.filter((s) => s.user_id === person.id);
        const theirTeach = theirSkills.filter((s) => s.direction === 'teach');
        const theirLearn = theirSkills.filter((s) => s.direction === 'learn');

        if (!theirTeach.length) return [];

        const complementaryTeach = theirTeach.filter((s) =>
          viewerLearn.some((v) => normalizeSkill(v.name) === normalizeSkill(s.name))
        );
        const complementaryLearn = viewerTeach.filter((s) =>
          theirLearn.some((t) => normalizeSkill(t.name) === normalizeSkill(s.name))
        );

        const primaryTeach = complementaryTeach[0] ?? theirTeach[0];
        const primaryOffered = complementaryLearn[0];
        const isTwoWay = complementaryTeach.length > 0 && complementaryLearn.length > 0;
        const overlap = hasAvailabilityOverlap(viewer.availability, person.availability);
        const ratingSummary = ratingsByUser[person.id] ?? { averageRating: 0, reviewCount: 0 };

        let score = 20;
        if (complementaryTeach.length > 0) {
          score += 35 + Math.min(10, (complementaryTeach.length - 1) * 5);
        }
        if (complementaryLearn.length > 0) {
          score += 25 + Math.min(10, (complementaryLearn.length - 1) * 5);
        }
        if (overlap) score += 8;
        if (primaryTeach.proficiency_level === 'Advanced') score += 6;
        else if (primaryTeach.proficiency_level === 'Intermediate') score += 4;
        else score += 2;

        if (ratingSummary.reviewCount > 0 && ratingSummary.averageRating >= 4) {
          score += 5;
        }

        const boundedScore = Math.min(99, score);
        const reasons: string[] = [];
        if (complementaryTeach.length > 0) {
          reasons.push(`Teaches ${primaryTeach.name}, which you want to learn`);
        } else {
          reasons.push(`Offers ${primaryTeach.name}`);
        }
        if (primaryOffered) {
          reasons.push(`Wants to learn ${primaryOffered.name} from you`);
        }
        if (overlap) {
          reasons.push('Overlapping availability');
        }

        return [
          {
            person,
            teaches: primaryTeach,
            offered: primaryOffered,
            complementaryTeach,
            complementaryLearn,
            score: boundedScore,
            isTwoWay,
            reason: reasons.join(' · '),
            ratingSummary,
          },
        ];
      })
      .sort((a, b) => {
        if (a.isTwoWay !== b.isTwoWay) return a.isTwoWay ? -1 : 1;
        return b.score - a.score;
      });
  },
};
