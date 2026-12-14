export function enterPaymentStep({ form, paymentPanel, button, titleElement, title = "Pago seguro", status, buttonLabel = "Preparando pago…" }) {
  if (form) form.hidden = true;
  if (paymentPanel) paymentPanel.hidden = false;
  if (button) {
    button.disabled = true;
    button.textContent = buttonLabel;
  }
  if (titleElement) titleElement.textContent = title;
  if (status) status.textContent = "Preparando pago seguro…";
}

export function returnToDetailsStep({ form, paymentPanel, button, focusSelector = null, buttonLabel = "Continuar al pago" }) {
  if (paymentPanel) paymentPanel.hidden = true;
  if (form) form.hidden = false;
  if (button) {
    button.disabled = false;
    button.textContent = buttonLabel;
  }
  if (focusSelector) document.querySelector(focusSelector)?.focus({ preventScroll: true });
}

export function setCheckoutStatus(element, message = "", error = false) {
  if (!element) return;
  element.textContent = message;
  element.dataset.state = error ? "error" : "";
}
