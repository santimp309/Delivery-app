// Defensa adicional para texto visible. El cliente debe seguir escapando al renderizar.
const SCRIPT_TAG = /<\s*\/?\s*script\b/i;
const HTML_TAG_START = /<\/?[a-z]/i;
// Se permiten tabulación, LF y CR para instrucciones de entrega multilínea.
const DISALLOWED_CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/;

export function containsScriptTag(text) {
  return SCRIPT_TAG.test(text);
}

export function containsInvalidDeliveryText(text) {
  const tagStart = text.search(HTML_TAG_START);
  const hasTag = tagStart !== -1 && text.indexOf('>', tagStart) !== -1;
  return hasTag || DISALLOWED_CONTROL.test(text);
}
