import './styles.css';
import { initRouter, registerRoute } from './router.js';
import { createAppShell, renderNavbar } from './ui/components.js';
import { renderAnalyzePage } from './pages/analyze.js';
import { renderLibraryPage } from './pages/library.js';
import { renderPlanPage } from './pages/plan.js';
import { renderProfilePage } from './pages/profile.js';
import { initToasts } from './ui/toasts.js';
import { initModal } from './ui/modal.js';
import { getCurrentUser, getSupabase, isSupabaseConfigured, loadProfile, mergeLocalFoodsIntoRemote } from './lib/supabaseClient.js';
import { getState, saveSettings, setFoods, setState } from './state.js';

const app = document.getElementById('app');
const shell = createAppShell();
app.appendChild(shell);

initToasts();
initModal();

registerRoute('/analyze', renderAnalyzePage);
registerRoute('/library', renderLibraryPage);
registerRoute('/plan', renderPlanPage);
registerRoute('/profile', renderProfilePage);

window.addEventListener('hashchange', () => renderNavbar(shell));

renderNavbar(shell);
initRouter(shell.querySelector('#page-root'));

const bootstrapSync = async () => {
  if (!isSupabaseConfigured()) return;

  const user = await getCurrentUser();
  setState({ user });

  if (user) {
    const mergedFoods = await mergeLocalFoodsIntoRemote(getState().foods);
    setFoods(mergedFoods);

    const profile = await loadProfile();
    if (profile) {
      saveSettings({
        goal: profile.goal,
        proteinTarget: profile.protein_target,
        calorieTarget: profile.calorie_target,
        activityLevel: profile.activity_level
      });
    }
  }

  const supabase = getSupabase();
  supabase?.auth.onAuthStateChange(async (_, session) => {
    const authUser = session?.user || null;
    setState({ user: authUser });
    if (authUser) {
      const mergedFoods = await mergeLocalFoodsIntoRemote(getState().foods);
      setFoods(mergedFoods);
    }
    window.dispatchEvent(new Event('hashchange'));
  });
};

bootstrapSync().catch(() => {});
