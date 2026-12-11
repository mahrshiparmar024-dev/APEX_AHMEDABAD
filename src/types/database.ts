export type UserRole = 'captain' | 'referee' | 'college_coordinator' | 'super_admin';

export type TeamStatus =
  | 'draft'
  | 'pending'
  | 'approved'
  | 'waitlisted'
  | 'rejected'
  | 'disqualified';

export type TournamentFormat =
  | 'single_elimination'
  | 'double_elimination'
  | 'round_robin';

export type TournamentStatus = 'draft' | 'registration_open' | 'active' | 'completed';

export type SeedingMethod = 'random' | 'manual' | 'registration_time';

export type MatchStatus =
  | 'scheduled'
  | 'check_in'
  | 'live'
  | 'awaiting_confirmation'
  | 'completed'
  | 'disputed'
  | 'forfeit';

export type BracketSide = 'winners' | 'losers' | 'grand_final' | 'round_robin';

export type DisputeStatus = 'open' | 'upheld' | 'overridden' | 'replay_ordered';

export type AnnouncementScope = 'all' | 'game' | 'college' | 'match';

export type TicketStatus = 'open' | 'in_progress' | 'resolved';

export interface PrizeTier {
  place: string;
  amount: string;
  percentage: string;
}

export interface SchedulePhase {
  id: string;
  day: string;
  timeIst: string;
  title: string;
  detail: string;
  venue: string;
}

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

export interface SponsorItem {
  id: string;
  name: string;
  tier: string;
  tagline: string;
}

export interface TournamentSettings {
  id: string;
  name: string;
  organizer: string;
  mode: string;
  venue: string;
  dates_label: string;
  entry_fee_label: string;
  prize_pool_total: string;
  prize_breakdown: PrizeTier[];
  registration_deadline: string;
  event_start_at: string;
  rules_markdown: string;
  rules_pdf_url: string | null;
  schedule_phases: SchedulePhase[];
  faqs: FaqItem[];
  sponsors: SponsorItem[];
  contact_email: string;
  updated_at: string;
}

export interface College {
  id: string;
  name: string;
  short_code: string;
  slug: string;
  is_host: boolean;
  logo_svg_or_url: string | null;
  city: string;
  created_at: string;
}

export interface Profile {
  id: string;
  email: string;
  full_name: string | null;
  role: UserRole;
  college_id: string | null;
  must_change_password: boolean;
  last_active_at: string | null;
  created_at: string;
}

export interface EmailVerificationChallenge {
  email: string;
  code_hash: string;
  expires_at: string;
  attempts: number;
  created_at: string;
}

export interface Game {
  id: string;
  slug: string;
  name: string;
  team_size: number;
  subs_allowed: number;
  format_summary: string;
  prize_pool: string;
  rules_summary: string | null;
  sort_order: number;
  is_active: boolean;
}

export interface Team {
  id: string;
  college_id: string;
  game_id: string;
  name: string;
  tag: string | null;
  captain_id: string;
  status: TeamStatus;
  reject_reason: string | null;
  admin_notes: string | null;
  seed: number | null;
  draft_step: number;
  consent_accepted: boolean;
  captain_email_verified: boolean;
  submitted_at: string | null;
  reviewed_at: string | null;
  reviewed_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface Player {
  id: string;
  team_id: string;
  is_captain: boolean;
  is_substitute: boolean;
  full_name: string;
  ingame_name: string;
  ingame_id: string;
  phone: string;
  email: string;
  id_doc_url: string | null;
  verified: boolean;
  created_at: string;
}

export interface Tournament {
  id: string;
  game_id: string;
  name: string;
  format: TournamentFormat;
  best_of: 1 | 3 | 5;
  team_cap: number;
  seeding_method: SeedingMethod;
  checkin_minutes: number;
  status: TournamentStatus;
  starts_at: string | null;
  created_at: string;
}

export interface MapScore {
  map: string;
  scoreA: number;
  scoreB: number;
}

export interface Match {
  id: string;
  match_code: string;
  tournament_id: string;
  bracket_side: BracketSide;
  round: number;
  position: number;
  team_a_id: string | null;
  team_b_id: string | null;
  score_a: number;
  score_b: number;
  map_scores: MapScore[];
  winner_id: string | null;
  status: MatchStatus;
  scheduled_at: string | null;
  venue_label: string | null;
  referee_id: string | null;
  team_a_checked_in_at: string | null;
  team_b_checked_in_at: string | null;
  team_a_confirmed: boolean;
  team_b_confirmed: boolean;
  next_match_id: string | null;
  next_match_slot: 'a' | 'b' | null;
  loser_next_match_id: string | null;
  loser_next_match_slot: 'a' | 'b' | null;
  override_reason: string | null;
  created_at: string;
  updated_at: string;
}

export interface MatchProof {
  id: string;
  match_id: string;
  uploaded_by: string;
  image_url: string;
  notes: string | null;
  created_at: string;
}

export interface Dispute {
  id: string;
  match_id: string;
  raised_by_team_id: string;
  raised_by_user_id: string;
  reason: string;
  evidence_urls: string[];
  counter_claim: string | null;
  counter_evidence_urls: string[];
  status: DisputeStatus;
  resolution_notes: string | null;
  resolved_by: string | null;
  resolved_at: string | null;
  created_at: string;
}

export interface RoomCredential {
  id: string;
  match_id: string;
  room_id_enc: string;
  password_enc: string;
  release_at: string;
  created_by: string | null;
  updated_at: string;
  credentials_email_sent_at?: string | null;
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  is_pinned: boolean;
  scope: AnnouncementScope;
  target_game_id: string | null;
  target_college_id: string | null;
  target_match_id: string | null;
  send_email: boolean;
  whatsapp_status: string;
  author_id: string | null;
  created_at: string;
}

export interface AuditLogEntry {
  id: string;
  actor_id: string | null;
  actor_role: UserRole | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  reason: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface SupportTicket {
  id: string;
  name: string;
  email: string;
  college_id: string | null;
  subject: string;
  message: string;
  status: TicketStatus;
  admin_reply: string | null;
  created_at: string;
}
