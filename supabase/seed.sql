-- ============================================================================
-- APEX AHMEDABAD '26 — REALISTIC SEED DATA (9 AHMEDABAD COLLEGES)
-- Note: For hosted Supabase, create matching auth.users rows via Admin API
-- or Supabase Dashboard before seeding profiles/teams.
-- ============================================================================

INSERT INTO tournament_settings (
  id, name, organizer, mode, venue, dates_label, entry_fee_label, prize_pool_total,
  prize_breakdown, registration_deadline, event_start_at, rules_markdown, rules_pdf_url,
  schedule_phases, faqs, sponsors, contact_email
) VALUES (
  '00000000-0000-4000-8000-000000000001',
  'APEX AHMEDABAD ''26',
  'DAIICT ESPORTS GUILD',
  'HYBRID — ONLINE QUALIFIERS / ON-CAMPUS FINALS',
  'DAIICT MAIN AUDITORIUM, GANDHINAGAR-AHMEDABAD',
  '15–18 JAN 2027',
  'FREE ENTRY (INVITED COLLEGES)',
  '₹2,50,000',
  '[{"place":"01 / CHAMPIONS","amount":"₹1,25,000","percentage":"50%"},{"place":"02 / RUNNERS-UP","amount":"₹75,000","percentage":"30%"},{"place":"03 / THIRD PLACE","amount":"₹35,000","percentage":"14%"},{"place":"04 / MVP BONUS","amount":"₹15,000","percentage":"06%"}]'::jsonb,
  '2027-01-10T18:29:59Z',
  '2027-01-15T04:30:00Z',
  '# 01. Eligibility & College Verification
All participants must be full-time students enrolled at one of the nine invited Ahmedabad colleges.

# 02. Roster & Substitution Policy
Teams lock upon approval. One substitute is allowed per squad title.

# 03. Check-In & Forfeit Rules
Check-in opens 30 minutes before match time and locks strictly at match start.

# 04. Match Integrity & Anti-Cheat
Official anti-cheat clients are mandatory across all competitive matches.

# 05. Disputes & Evidence
Captains have 15 minutes post-match to file disputes with uncropped screenshots.',
  '/api/rules/pdf',
  '[{"id":"p1","day":"DAY 01 — 15 JAN","timeIst":"10:00 IST","title":"ONLINE QUALIFIERS & ROUND OF 16","detail":"Mumbai dedicated servers. Captain check-in opens 30m before slot.","venue":"ONLINE / DISCORD LOBBIES"},{"id":"p2","day":"DAY 02 — 16 JAN","timeIst":"11:00 IST","title":"QUARTERFINALS & BGMI GROUP STAGE","detail":"Best-of-3 series begin for VALORANT and CS2; 3 BGMI lobbies.","venue":"ONLINE / BROADCAST FEED"},{"id":"p3","day":"DAY 03 — 17 JAN","timeIst":"12:00 IST","title":"SEMIFINALS & LOSERS BRACKET FINALS","detail":"Top 4 college rosters lock in LAN seeding for campus finals.","venue":"HYBRID / STREAM ARENA"},{"id":"p4","day":"DAY 04 — 18 JAN","timeIst":"14:00 IST","title":"LAN GRAND FINALS & TROPHY CEREMONY","detail":"Live stage broadcast, referee desk, hardware check, prize distribution.","venue":"DAIICT MAIN AUDITORIUM"}]'::jsonb,
  '[{"id":"f1","question":"WHO IS ELIGIBLE TO COMPETE IN APEX AHMEDABAD ''26?","answer":"Only currently enrolled students from the 9 invited Ahmedabad colleges may compete."},{"id":"f2","question":"HOW MANY TEAMS CAN EACH COLLEGE REGISTER PER GAME?","answer":"Each college is permitted one official varsity squad per game title."}]'::jsonb,
  '[{"id":"s1","name":"VOLTIX HARDWARE","tier":"TITLE PARTNER","tagline":"240Hz LAN Stage Displays"},{"id":"s2","name":"PINGZERO FIBER","tier":"NETWORK PARTNER","tagline":"Dedicated Mumbai Routing"}]'::jsonb,
  'esports@daiict.ac.in'
) ON CONFLICT (id) DO NOTHING;

INSERT INTO colleges (id, name, short_code, slug, is_host, city) VALUES
  ('10000000-0000-4000-8000-000000000001', 'Dhirubhai Ambani Institute (DAIICT)', 'DAIICT', 'daiict', true, 'Ahmedabad'),
  ('10000000-0000-4000-8000-000000000002', 'Nirma University', 'NIRMA', 'nirma', false, 'Ahmedabad'),
  ('10000000-0000-4000-8000-000000000003', 'Pandit Deendayal Energy University', 'PDEU', 'pdeu', false, 'Ahmedabad'),
  ('10000000-0000-4000-8000-000000000004', 'L.D. College of Engineering', 'LDCE', 'ldce', false, 'Ahmedabad'),
  ('10000000-0000-4000-8000-000000000005', 'Ahmedabad University', 'AU', 'ahmedabad-university', false, 'Ahmedabad'),
  ('10000000-0000-4000-8000-000000000006', 'CEPT University', 'CEPT', 'cept', false, 'Ahmedabad'),
  ('10000000-0000-4000-8000-000000000007', 'GLS University', 'GLS', 'gls', false, 'Ahmedabad'),
  ('10000000-0000-4000-8000-000000000008', 'Vishwakarma Govt. Engineering College', 'VGEC', 'vgec', false, 'Ahmedabad'),
  ('10000000-0000-4000-8000-000000000009', 'Silver Oak University', 'SOU', 'silver-oak', false, 'Ahmedabad')
ON CONFLICT (id) DO NOTHING;

INSERT INTO games (id, slug, name, team_size, subs_allowed, format_summary, prize_pool, rules_summary, sort_order) VALUES
  ('20000000-0000-4000-8000-000000000001', 'valorant', 'VALORANT', 5, 1, '5V5 • SINGLE ELIMINATION • BO3 FINALS', '₹85,000', 'Mumbai server, Tournament Mode ON', 1),
  ('20000000-0000-4000-8000-000000000002', 'bgmi', 'BGMI', 4, 1, '4V4 SQUAD • 6-MATCH POINTS CIRCUIT', '₹65,000', 'Mobile only; Erangel/Miramar/Sanhok', 2),
  ('20000000-0000-4000-8000-000000000003', 'cs2', 'COUNTER-STRIKE 2', 5, 1, '5V5 • DOUBLE ELIMINATION • MR12', '₹60,000', 'Active Duty map pool', 3),
  ('20000000-0000-4000-8000-000000000004', 'eafc25', 'EA FC 25', 1, 0, '1V1 • ROUND ROBIN + TOP 4 KNOCKOUT', '₹40,000', '6-min halves, Tactical Defending', 4)
ON CONFLICT (id) DO NOTHING;
