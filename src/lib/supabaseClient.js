import { createClient } from '@supabase/supabase-js';
import { APP_CONFIG } from '../config.js';

let client;

export const isSupabaseConfigured = () => Boolean(APP_CONFIG.supabaseUrl && APP_CONFIG.supabaseAnonKey);

export const getSupabase = () => {
  if (!isSupabaseConfigured()) return null;
  if (!client) {
    client = createClient(APP_CONFIG.supabaseUrl, APP_CONFIG.supabaseAnonKey, {
      auth: { persistSession: true, autoRefreshToken: true }
    });
  }
  return client;
};

export const getCurrentUser = async () => {
  const supabase = getSupabase();
  if (!supabase) return null;
  const { data } = await supabase.auth.getUser();
  return data.user || null;
};

export const signInWithEmail = async (email) => {
  const supabase = getSupabase();
  if (!supabase) throw new Error('Supabase is not configured');
  const { error } = await supabase.auth.signInWithOtp({ email });
  if (error) throw error;
};

export const signOut = async () => {
  const supabase = getSupabase();
  if (!supabase) return;
  await supabase.auth.signOut();
};

export const loadRemoteFoods = async () => {
  const supabase = getSupabase();
  const user = await getCurrentUser();
  if (!supabase || !user) return [];
  const { data, error } = await supabase
    .from('foods')
    .select('*')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data || [];
};

export const upsertRemoteFood = async (food) => {
  const supabase = getSupabase();
  const user = await getCurrentUser();
  if (!supabase || !user) return;

  const payload = {
    id: food.id,
    user_id: user.id,
    is_library: false,
    name: food.name,
    serving_size: food.serving_size,
    calories: Math.round(food.calories || 0),
    protein_g: food.protein_g || 0,
    carbs_g: food.carbs_g || 0,
    fat_g: food.fat_g || 0,
    fiber_g: food.fiber_g || 0,
    ingredients_text: food.ingredients_text || '',
    detected_sources: food.detected_sources || [],
    primary_source: food.primary_protein_source || 'unknown',
    bv_reference: food.bv_reference || 59,
    quality_score: food.quality_score || 0,
    confidence: food.confidence || 'Low'
  };

  const { error } = await supabase.from('foods').upsert(payload);
  if (error) throw error;
};

export const deleteRemoteFood = async (foodId) => {
  const supabase = getSupabase();
  if (!supabase) return;
  const { error } = await supabase.from('foods').delete().eq('id', foodId);
  if (error) throw error;
};

export const loadProfile = async () => {
  const supabase = getSupabase();
  const user = await getCurrentUser();
  if (!supabase || !user) return null;
  const { data, error } = await supabase.from('profiles').select('*').eq('id', user.id).single();
  if (error && error.code !== 'PGRST116') throw error;
  return data || null;
};

export const saveProfileRemote = async (settings) => {
  const supabase = getSupabase();
  const user = await getCurrentUser();
  if (!supabase || !user) return;
  const { error } = await supabase.from('profiles').upsert({
    id: user.id,
    goal: settings.goal,
    protein_target: settings.proteinTarget,
    calorie_target: settings.calorieTarget,
    activity_level: settings.activityLevel
  });
  if (error) throw error;
};

export const saveMealPlanRemote = async (plan) => {
  const supabase = getSupabase();
  const user = await getCurrentUser();
  if (!supabase || !user || !plan) return;
  const { error } = await supabase.from('meal_plans').insert({
    id: crypto.randomUUID(),
    user_id: user.id,
    plan_json: plan
  });
  if (error) throw error;
};

export const mergeLocalFoodsIntoRemote = async (localFoods) => {
  const remoteFoods = await loadRemoteFoods();
  const remoteIds = new Set(remoteFoods.map((food) => food.id));

  for (const local of localFoods) {
    if (!remoteIds.has(local.id)) {
      await upsertRemoteFood(local);
    }
  }

  const mergedRemote = await loadRemoteFoods();
  return mergedRemote.map((item) => ({
    id: item.id,
    name: item.name,
    serving_size: item.serving_size,
    calories: item.calories,
    protein_g: item.protein_g,
    carbs_g: item.carbs_g,
    fat_g: item.fat_g,
    fiber_g: item.fiber_g,
    ingredients_text: item.ingredients_text,
    detected_sources: item.detected_sources || [],
    primary_protein_source: item.primary_source,
    bv_reference: item.bv_reference,
    quality_score: item.quality_score,
    confidence: item.confidence,
    tags: item.tags || []
  }));
};
