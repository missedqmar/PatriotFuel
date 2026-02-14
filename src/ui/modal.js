let modalRoot;

export const initModal = () => {
  modalRoot = document.createElement('div');
  modalRoot.id = 'modal-root';
  document.body.appendChild(modalRoot);
};

export const openModal = ({ title, contentHtml, onConfirm, confirmLabel = 'Save' }) => {
  if (!modalRoot) return;
  modalRoot.innerHTML = `
    <dialog id="pf-modal" class="modal modal-open">
      <div class="modal-box max-w-2xl">
        <h3 class="font-semibold text-lg">${title}</h3>
        <div class="py-4">${contentHtml}</div>
        <div class="modal-action">
          <button class="btn" id="pf-modal-cancel">Cancel</button>
          <button class="btn btn-primary" id="pf-modal-confirm">${confirmLabel}</button>
        </div>
      </div>
    </dialog>
  `;

  modalRoot.querySelector('#pf-modal-cancel').onclick = closeModal;
  modalRoot.querySelector('#pf-modal-confirm').onclick = () => onConfirm?.();
};

export const closeModal = () => {
  if (!modalRoot) return;
  modalRoot.innerHTML = '';
};
