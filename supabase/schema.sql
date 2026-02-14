create extension if not exists "pgcrypto";

create table if not exists profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  goal text,
  protein_target int,
  calorie_target int,
  activity_level text,
  created_at timestamp with time zone default now()
);

create table if not exists foods (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  is_library boolean default false,
  name text not null,
  serving_size text,
  calories int,
  protein_g float,
  carbs_g float,
  fat_g float,
  fiber_g float,
  ingredients_text text,
  detected_sources jsonb,
  primary_source text,
  bv_reference int,
  quality_score int,
  confidence text,
  tags jsonb,
  created_at timestamp with time zone default now()
);

create table if not exists meal_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  plan_json jsonb,
  created_at timestamp with time zone default now()
);

alter table profiles enable row level security;
alter table foods enable row level security;
alter table meal_plans enable row level security;

-- profiles: owner only
create policy "profiles_select_own" on profiles
for select using (auth.uid() = id);

create policy "profiles_upsert_own" on profiles
for all using (auth.uid() = id) with check (auth.uid() = id);

-- foods: public read for library rows + user owns personal rows
create policy "foods_select_library_or_own" on foods
for select using (is_library = true or user_id = auth.uid());

create policy "foods_insert_own" on foods
for insert with check (user_id = auth.uid());

create policy "foods_update_own" on foods
for update using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "foods_delete_own" on foods
for delete using (user_id = auth.uid());

-- meal_plans: owner only
create policy "meal_plans_select_own" on meal_plans
for select using (user_id = auth.uid());

create policy "meal_plans_insert_own" on meal_plans
for insert with check (user_id = auth.uid());
