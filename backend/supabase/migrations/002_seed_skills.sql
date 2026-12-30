-- ============================================================================
-- Seed initial skill catalog categories & common skills
-- ============================================================================

insert into public.skills (name, category)
values
  ('Python', 'Data'),
  ('SQL', 'Data'),
  ('Data Visualization', 'Data'),
  ('Machine Learning', 'Data'),
  ('React', 'Engineering'),
  ('TypeScript', 'Engineering'),
  ('JavaScript', 'Engineering'),
  ('Node.js', 'Engineering'),
  ('Next.js', 'Engineering'),
  ('Git & GitHub', 'Engineering'),
  ('Docker', 'DevOps'),
  ('UI/UX Design', 'Design'),
  ('Figma', 'Design'),
  ('Tailwind CSS', 'Design'),
  ('HTML & CSS', 'Design'),
  ('UI Prototyping', 'Design'),
  ('Accessibility', 'Design'),
  ('Excel & Analytics', 'Business'),
  ('Product Management', 'Business'),
  ('Public Speaking', 'Communication')
on conflict do nothing;
