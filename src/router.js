const routes = new Map();

export const registerRoute = (route, renderFn) => {
  routes.set(route, renderFn);
};

export const getCurrentRoute = () => {
  const hash = location.hash.replace('#', '').trim();
  return hash || '/analyze';
};

export const navigate = (route) => {
  if (getCurrentRoute() === route) {
    window.dispatchEvent(new Event('hashchange'));
    return;
  }
  location.hash = route;
};

export const initRouter = (mountEl) => {
  const renderRoute = () => {
    const route = getCurrentRoute();
    const render = routes.get(route) || routes.get('/analyze');
    mountEl.innerHTML = '';
    render(mountEl);
  };

  window.addEventListener('hashchange', renderRoute);
  renderRoute();
};
