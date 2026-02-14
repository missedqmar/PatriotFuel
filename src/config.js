export const APP_CONFIG = {
  workerBaseUrl: import.meta.env.VITE_WORKER_BASE_URL || 'http://localhost:8787',
  supabaseUrl: import.meta.env.VITE_SUPABASE_URL || '',
  supabaseAnonKey: import.meta.env.VITE_SUPABASE_ANON_KEY || ''
};

export const STORAGE_KEYS = {
  foods: 'pf_foods',
  settings: 'pf_settings',
  mealPlan: 'pf_meal_plan'
};
