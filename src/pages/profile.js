import {
  getCurrentUser,
  isSupabaseConfigured,
  loadProfile,
  saveProfileRemote,
  signInWithEmail,
  signOut
} from '../lib/supabaseClient.js';
import { getState, saveSettings, setState } from '../state.js';
import { toast } from '../ui/toasts.js';

export const renderProfilePage = (mount) => {
  const state = getState();

  const render = async () => {
    const user = await getCurrentUser();
    if (user !== state.user) setState({ user });

    mount.innerHTML = `
      <section class="space-y-4">
        <div class="card bg-base-100 border border-base-300 shadow-sm">
          <div class="card-body">
            <h1 class="card-title text-3xl">Profile</h1>
            <p class="text-sm opacity-80">Sign in is optional and only used for sync across devices.</p>

            <div class="divider">Optional Sign In</div>
            ${
              isSupabaseConfigured()
                ? `<div class="flex flex-wrap gap-2 items-center">
                    <input id="signin-email" class="input input-bordered" type="email" placeholder="you@email.com" />
                    <button id="signin-btn" class="btn">Send magic link</button>
                    ${user ? `<span class="badge badge-success">Signed in: ${user.email}</span><button id="signout-btn" class="btn btn-outline">Sign out</button>` : '<span class="text-sm opacity-70">Currently signed out</span>'}
                  </div>`
                : '<p class="text-sm">Supabase is not configured. App works local-first without login.</p>'
            }
          </div>
        </div>

        <div class="card bg-base-100 border border-base-300 shadow-sm">
          <div class="card-body">
            <h2 class="card-title">User Settings</h2>
            <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
              <label class="form-control">
                <span class="label-text">Goal</span>
                <select id="goal" class="select select-bordered">
                  <option value="lose_weight" ${state.settings.goal === 'lose_weight' ? 'selected' : ''}>Lose weight</option>
                  <option value="gain_muscle" ${state.settings.goal === 'gain_muscle' ? 'selected' : ''}>Gain muscle</option>
                </select>
              </label>
              <label class="form-control">
                <span class="label-text">Activity level</span>
                <select id="activity" class="select select-bordered">
                  <option value="low" ${state.settings.activityLevel === 'low' ? 'selected' : ''}>Low</option>
                  <option value="moderate" ${state.settings.activityLevel === 'moderate' ? 'selected' : ''}>Moderate</option>
                  <option value="high" ${state.settings.activityLevel === 'high' ? 'selected' : ''}>High</option>
                </select>
              </label>
              <label class="form-control">
                <span class="label-text">Protein target (g/day)</span>
                <input id="protein-target" class="input input-bordered" type="number" value="${state.settings.proteinTarget}" />
              </label>
              <label class="form-control">
                <span class="label-text">Calorie target (kcal/day)</span>
                <input id="calorie-target" class="input input-bordered" type="number" value="${state.settings.calorieTarget}" />
              </label>
            </div>
            <div class="card-actions justify-end mt-2">
              <button class="btn btn-primary" id="save-settings-btn">Save settings</button>
            </div>
          </div>
        </div>

        <div class="alert">
          <span>
            PatriotFuel is for educational use only and not medical advice. If you have medical conditions, consult a licensed dietitian or doctor.
          </span>
        </div>
      </section>
    `;

    if (isSupabaseConfigured()) {
      const signInBtn = mount.querySelector('#signin-btn');
      if (signInBtn) {
        signInBtn.onclick = async () => {
          const email = mount.querySelector('#signin-email').value.trim();
          if (!email) {
            toast('Enter an email address.', 'warning');
            return;
          }
          try {
            await signInWithEmail(email);
            toast('Magic link sent. Check your email.', 'success');
          } catch {
            toast('Unable to send magic link.', 'error');
          }
        };
      }

      const signOutBtn = mount.querySelector('#signout-btn');
      if (signOutBtn) {
        signOutBtn.onclick = async () => {
          await signOut();
          setState({ user: null });
          toast('Signed out.', 'info');
          render();
        };
      }
    }

    mount.querySelector('#save-settings-btn').onclick = async () => {
      const next = {
        goal: mount.querySelector('#goal').value,
        activityLevel: mount.querySelector('#activity').value,
        proteinTarget: Number(mount.querySelector('#protein-target').value) || 0,
        calorieTarget: Number(mount.querySelector('#calorie-target').value) || 0
      };
      saveSettings(next);
      try {
        await saveProfileRemote(next);
      } catch {
        toast('Saved locally. Cloud profile sync unavailable.', 'info');
        return;
      }
      toast('Settings saved.', 'success');
    };
  };

  render();

  loadProfile()
    .then((profile) => {
      if (!profile) return;
      saveSettings({
        goal: profile.goal,
        proteinTarget: profile.protein_target,
        calorieTarget: profile.calorie_target,
        activityLevel: profile.activity_level
      });
      render();
    })
    .catch(() => {});
};
