import { expect, it } from 'vitest';
import { containsScriptTag } from '../src/utils/textValidators.js';

it.each(['<script>alert(1)</script>', 'antes <ScRiPt src="local">', '</script>'])(
  'detecta una etiqueta script en %s', (text) => expect(containsScriptTag(text)).toBe(true)
);

it.each(['JavaScript', 'precio < 10', 'A & B'])(
  'conserva texto sin etiquetas script en %s', (text) => expect(containsScriptTag(text)).toBe(false)
);
