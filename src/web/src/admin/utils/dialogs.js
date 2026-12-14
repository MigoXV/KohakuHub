import { showMessage, dialogs } from "@shared/feedback";

export function showSuccess(message) {
  return showMessage.success(message);
}

export function showError(message) {
  return showMessage.error(message);
}

export function showWarning(message) {
  return showMessage.warning(message);
}

export function showInfo(message) {
  return showMessage.info(message);
}

/**
 * Show a confirmation dialog. Resolves when the operator clicks the confirm
 * button, rejects otherwise (e.g. cancel or backdrop click). Callers should
 * wrap the call in ``try / catch`` and treat rejection as cancel.
 *
 * @param {string} title
 * @param {string} message
 * @param {Object} [options]
 * @param {string} [options.confirmText="Confirm"]
 * @param {string} [options.cancelText="Cancel"]
 * @param {string} [options.type="warning"]
 * @returns {Promise<void>}
 */
export function confirmDialog(title, message, options = {}) {
  return dialogs.confirm(message, title, {
    confirmButtonText: options.confirmText || "Confirm",
    cancelButtonText: options.cancelText || "Cancel",
    type: options.type || "warning",
  });
}
