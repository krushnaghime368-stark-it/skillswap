import type { DashboardStats, WorkspaceData } from '../types/database';
import { exchangeService } from './exchangeService';
import { notificationService } from './notificationService';
import { profileService } from './profileService';
import { reviewService } from './reviewService';
import { sessionService } from './sessionService';
import { skillsService } from './skillsService';

export const workspaceService = {
  async loadWorkspace(userId: string, email = '', fallbackName = 'SkillSwap Member'): Promise<WorkspaceData> {
    const [viewer, profiles, skillsCatalog, userSkills, exchanges, sessions, reviews, notifications] =
      await Promise.all([
        profileService.getOrCreateProfile(userId, email, fallbackName),
        profileService.listActiveProfiles(),
        skillsService.listCatalog(),
        skillsService.listAllUserSkills(),
        exchangeService.listUserExchanges(userId),
        sessionService.listUserSessions(userId),
        reviewService.listAllReviews(),
        notificationService.listNotifications(userId),
      ]);

    const mergedProfiles = profiles.some((p) => p.id === viewer.id)
      ? profiles
      : [viewer, ...profiles];

    const ratingsByUser = reviewService.computeRatingsByUser(reviews);

    const mySkills = userSkills.filter((s) => s.user_id === viewer.id);
    const completedSessions = sessions.filter((s) => s.status === 'completed');
    const teachingMinutes = completedSessions
      .filter((s) => s.host_id === viewer.id)
      .reduce((acc, s) => acc + s.duration_minutes, 0);
    const learningMinutes = completedSessions
      .filter((s) => s.partner_id === viewer.id)
      .reduce((acc, s) => acc + s.duration_minutes, 0);

    const stats: DashboardStats = {
      totalExchanges: exchanges.length,
      activeExchanges: exchanges.filter((e) => e.status === 'accepted').length,
      pendingRequests: exchanges.filter((e) => e.status === 'pending').length,
      completedSessions: completedSessions.length,
      teachingSkillsCount: mySkills.filter((s) => s.direction === 'teach').length,
      learningInterestsCount: mySkills.filter((s) => s.direction === 'learn').length,
      learningHours: Number((learningMinutes / 60).toFixed(1)),
      teachingHours: Number((teachingMinutes / 60).toFixed(1)),
    };

    return {
      viewer,
      profiles: mergedProfiles,
      skillsCatalog,
      userSkills,
      exchanges,
      sessions,
      reviews,
      notifications,
      ratingsByUser,
      stats,
    };
  },
};
