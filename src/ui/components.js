import { getCurrentRoute, navigate } from '../router.js';

const navItems = [
  { route: '/analyze', label: 'Analyze' },
  { route: '/library', label: 'Food Library' },
  { route: '/plan', label: 'Meal Plan' },
  { route: '/profile', label: 'Profile' }
];

export const createAppShell = () => {
  const shell = document.createElement('div');
  shell.className = 'min-h-screen';
  shell.innerHTML = `
    <div class="navbar flex-col md:flex-row bg-base-100 border-b border-base-300 px-4 md:px-8 sticky top-0 z-30">
      <div class="flex-1">
        <button id="pf-logo" class="btn btn-ghost text-xl normal-case">PatriotFuel</button>
      </div>
      <div class="w-full md:w-auto">
        <div id="pf-nav" class="tabs tabs-boxed w-full grid-cols-2 sm:grid-cols-4 bg-base-200"></div>
      </div>
    </div>
    <main id="page-root" class="max-w-6xl mx-auto p-4 md:p-8"></main>
  `;

  shell.querySelector('#pf-logo').onclick = () => navigate('/analyze');
  return shell;
};

export const renderNavbar = (shell) => {
  const nav = shell.querySelector('#pf-nav');
  if (!nav) return;
  const active = getCurrentRoute();

  nav.innerHTML = navItems
    .map(
      (item) => `
      <button class="tab px-2 ${item.route === active ? 'tab-active' : ''}" data-route="${item.route}">
        ${item.label}
      </button>
    `
    )
    .join('');

  nav.querySelectorAll('button[data-route]').forEach((btn) => {
    btn.onclick = () => navigate(btn.dataset.route);
  });
};

export const pageCard = (title, subtitle = '') => `
  <div class="card bg-base-100 shadow-sm border border-base-300">
    <div class="card-body">
      <h2 class="card-title text-2xl">${title}</h2>
      ${subtitle ? `<p class="text-sm text-base-content/70">${subtitle}</p>` : ''}
    </div>
  </div>
`;
