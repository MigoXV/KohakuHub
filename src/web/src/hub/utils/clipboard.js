/**
 * Copy text to clipboard with fallback for non-secure contexts
 * @param {string} text - Text to copy
 * @returns {Promise<boolean>} - True if successful
 */
export async function copyToClipboard(text) {
  // Try modern Clipboard API first (requires HTTPS or localhost)
  if (navigator.clipboard && navigator.clipboard.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (err) {
      console.warn(
        "Clipboard API failed, falling back to textarea method:",
        err,
      );
    }
  }

  // Fallback for non-secure contexts (HTTP)
  return copyToClipboardFallback(text);
}

/**
 * Fallback method using textarea (works in non-secure contexts)
 * @param {string} text - Text to copy
 * @returns {boolean} - True if successful
 */
function copyToClipboardFallback(text) {
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.style.position = "fixed";
  textarea.style.left = "-9999px";
  textarea.style.top = "-9999px";
  // A modal traps focus, so its temporary selection must stay inside it.
  const origin = document.activeElement;
  const root =
    origin?.closest('[role="dialog"],[role="alertdialog"]') ?? document.body;
  root.appendChild(textarea);
  try {
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    return document.execCommand("copy");
  } catch (err) {
    console.error("Fallback copy failed:", err);
    return false;
  } finally {
    textarea.remove();
    if (origin instanceof HTMLElement && origin.isConnected)
      origin.focus({ preventScroll: true });
  }
}
