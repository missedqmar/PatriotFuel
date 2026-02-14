import { STORAGE_KEYS } from './config.js';

const defaultSettings = {
  goal: 'gain_muscle',
  proteinTarget: 140,
  calorieTarget: 2200,
  activityLevel: 'moderate'
};

const loadJSON = (key, fallback) => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
};

const state = {
  foods: loadJSON(STORAGE_KEYS.foods, []),
  settings: loadJSON(STORAGE_KEYS.settings, defaultSettings),
  mealPlan: loadJSON(STORAGE_KEYS.mealPlan, null),
  analysisResult: null,
  user: null,
  loading: false
};

const listeners = new Set();

export const getState = () => state;

export const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

const notify = () => listeners.forEach((listener) => listener(state));

export const setState = (partial) => {
  Object.assign(state, partial);
  notify();
};

const persistFoods = () => localStorage.setItem(STORAGE_KEYS.foods, JSON.stringify(state.foods));
const persistSettings = () => localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(state.settings));
const persistMealPlan = () => localStorage.setItem(STORAGE_KEYS.mealPlan, JSON.stringify(state.mealPlan));

export const setFoods = (foods) => {
  state.foods = foods;
  persistFoods();
  notify();
};

export const saveFood = (food) => {
  const existing = state.foods.find((f) => f.id === food.id);
  if (existing) {
    Object.assign(existing, food);
  } else {
    state.foods.unshift(food);
  }
  persistFoods();
  notify();
};

export const deleteFoodById = (id) => {
  state.foods = state.foods.filter((food) => food.id !== id);
  persistFoods();
  notify();
};

export const saveSettings = (settings) => {
  state.settings = settings;
  persistSettings();
  notify();
};

export const saveMealPlan = (mealPlan) => {
  state.mealPlan = mealPlan;
  persistMealPlan();
  notify();
};

export const setAnalysisResult = (analysisResult) => {
  state.analysisResult = analysisResult;
  notify();
};
