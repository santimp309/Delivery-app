// Defensa adicional para texto visible. El cliente debe seguir escapando al renderizar.
const SCRIPT_TAG = /<\s*\/?\s*script\b/i;

export function containsScriptTag(text) {
  return SCRIPT_TAG.test(text);
}
