-- Run this in Supabase SQL Editor (Dashboard > SQL Editor)

-- First, create a demo user in auth.users
INSERT INTO auth.users (
  id,
  instance_id,
  email,
  encrypted_password,
  email_confirmed_at,
  created_at,
  updated_at,
  raw_app_meta_data,
  raw_user_meta_data,
  aud,
  role
) VALUES (
  '00000000-0000-0000-0000-000000000001',
  '00000000-0000-0000-0000-000000000000',
  'demo@microgames.dev',
  crypt('demo123456', gen_salt('bf')),
  NOW(),
  NOW(),
  NOW(),
  '{"provider":"email","providers":["email"]}',
  '{}',
  'authenticated',
  'authenticated'
) ON CONFLICT (id) DO NOTHING;

-- The trigger should auto-create profile, but let's ensure it exists
INSERT INTO public.profiles (id, username, display_name)
VALUES ('00000000-0000-0000-0000-000000000001', 'demo_creator', 'Demo Creator')
ON CONFLICT (id) DO UPDATE SET username = 'demo_creator', display_name = 'Demo Creator';

-- Insert sample games
INSERT INTO public.games (id, creator_id, instruction, duration, tags, code_path, code_hash, status, published_at)
VALUES
  ('tap-target-001', '00000000-0000-0000-0000-000000000001', 'TAP!', 4, ARRAY['tap', 'simple'], 'games/tap-target-001/main.js', 'seed-tap', 'published', NOW()),
  ('dodge-squares-001', '00000000-0000-0000-0000-000000000001', 'DODGE!', 4, ARRAY['dodge', 'reflex'], 'games/dodge-squares-001/main.js', 'seed-dodge', 'published', NOW()),
  ('catch-stars-001', '00000000-0000-0000-0000-000000000001', 'CATCH!', 4, ARRAY['catch', 'collect'], 'games/catch-stars-001/main.js', 'seed-catch', 'published', NOW())
ON CONFLICT (id) DO NOTHING;

-- Verify
SELECT 'Games created:' as status, count(*) as count FROM public.games WHERE status = 'published';
SELECT 'Game stats:' as status, count(*) as count FROM public.game_stats;
