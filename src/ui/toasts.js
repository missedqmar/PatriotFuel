let host;

export const initToasts = () => {
  host = document.createElement('div');
  host.className = 'toast toast-top toast-end z-50';
  document.body.appendChild(host);
};

export const toast = (message, type = 'info') => {
  if (!host) return;
  const color = {
    info: 'alert-info',
    success: 'alert-success',
    warning: 'alert-warning',
    error: 'alert-error'
  }[type] || 'alert-info';

  const item = document.createElement('div');
  item.className = `alert ${color} shadow-lg`;
  item.innerHTML = `<span>${message}</span>`;
  host.appendChild(item);
  setTimeout(() => item.remove(), 2800);
};
