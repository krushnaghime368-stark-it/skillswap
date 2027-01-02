export type SkillDirection = 'teach' | 'learn';
export type ProficiencyLevel = 'Beginner' | 'Intermediate' | 'Advanced';
export type ExchangeStatus = 'pending' | 'accepted' | 'rejected' | 'cancelled';
export type SessionStatus = 'scheduled' | 'host_completed' | 'partner_completed' | 'completed' | 'cancelled';
export type NotificationType =
  | 'exchange_request'
  | 'exchange_update'
  | 'message'
  | 'session'
  | 'review'
  | 'system';

export interface Profile {
  id: string;
  full_name: string;
  email: string;
  headline: string;
  bio: string;
  avatar_url: string;
  education: string;
  interests: string;
  languages: string;
  availability: string;
  location: string;
  onboarded: boolean;
  role: 'member' | 'admin';
  status: 'active' | 'suspended';
  created_at: string;
  updated_at: string;
}

export interface SkillCatalog {
  id: string;
  name: string;
  category: string;
  created_at: string;
}

export interface UserSkill {
  id: string;
  user_id: string;
  skill_id: string;
  direction: SkillDirection;
  proficiency_level: ProficiencyLevel;
  description: string;
  created_at: string;
  updated_at: string;
}

export interface UserSkillWithDetails extends UserSkill {
  name: string;
  category: string;
}

export interface ExchangeRequest {
  id: string;
  sender_id: string;
  receiver_id: string;
  offered_skill_id: string | null;
  wanted_skill_id: string | null;
  offered_skill_name: string;
  wanted_skill_name: string;
  message: string;
  status: ExchangeStatus;
  created_at: string;
  updated_at: string;
}

export interface Conversation {
  id: string;
  exchange_request_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface ConversationMember {
  id: string;
  conversation_id: string;
  user_id: string;
  last_read_at: string | null;
  cleared_at: string | null;
  hidden_at: string | null;
  joined_at: string;
}

export interface Message {
  id: string;
  conversation_id: string;
  sender_id: string;
  content: string;
  is_read: boolean;
  read_at: string | null;
  attachment_path: string | null;
  attachment_name: string | null;
  attachment_mime: string | null;
  attachment_size: number | null;
  created_at: string;
}

export interface ConversationSummary {
  conversationId: string;
  partner: Profile;
  lastMessage: Message | null;
  unreadCount: number;
}

export interface Session {
  id: string;
  host_id: string;
  partner_id: string;
  exchange_request_id: string | null;
  title: string;
  skill_name: string;
  starts_at: string;
  duration_minutes: number;
  status: SessionStatus;
  session_kind: 'scheduled' | 'instant';
  notes: string;
  resources: string;
  meet_url: string;
  meeting_room_id: string;
  created_at: string;
  updated_at: string;
}

export interface LearningPlaylist {
  id: string;
  exchange_id: string;
  created_by: string;
  title: string;
  description: string;
  sort_order: number;
  created_at: string;
  updated_at?: string;
}

export interface LearningResource {
  id: string;
  exchange_id: string;
  uploader_id: string;
  playlist_id?: string | null;
  sort_order?: number;
  duration_seconds?: number | null;
  original_filename?: string;
  title: string;
  description: string;
  file_path: string;
  file_type: 'application/pdf' | 'video/mp4' | 'video/webm' | 'video/quicktime' | 'image/jpeg' | 'image/png' | 'image/webp';
  file_size: number;
  created_at: string;
  updated_at?: string;
}

export interface LessonProgress {
  id: string;
  resource_id: string;
  exchange_id: string;
  user_id: string;
  completed: boolean;
  completed_at: string;
  updated_at?: string;
}

export interface Review {
  id: string;
  reviewer_id: string;
  reviewee_id: string;
  session_id: string | null;
  exchange_request_id: string | null;
  rating: number;
  comment: string;
  created_at: string;
}

export interface UserRatingSummary {
  averageRating: number;
  reviewCount: number;
}

export interface Notification {
  id: string;
  user_id: string;
  type: NotificationType;
  title: string;
  body: string;
  link: string;
  is_read: boolean;
  created_at: string;
}

export interface MatchResult {
  person: Profile;
  teaches: UserSkillWithDetails;
  offered?: UserSkillWithDetails;
  complementaryTeach: UserSkillWithDetails[];
  complementaryLearn: UserSkillWithDetails[];
  score: number;
  isTwoWay: boolean;
  reason: string;
  ratingSummary: UserRatingSummary;
}

export interface DashboardStats {
  totalExchanges: number;
  activeExchanges: number;
  pendingRequests: number;
  completedSessions: number;
  teachingSkillsCount: number;
  learningInterestsCount: number;
  learningHours: number;
  teachingHours: number;
}

export interface WorkspaceData {
  viewer: Profile;
  profiles: Profile[];
  skillsCatalog: SkillCatalog[];
  userSkills: UserSkillWithDetails[];
  exchanges: ExchangeRequest[];
  sessions: Session[];
  reviews: Review[];
  notifications: Notification[];
  ratingsByUser: Record<string, UserRatingSummary>;
  stats: DashboardStats;
}
