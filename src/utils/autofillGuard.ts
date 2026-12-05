export const ANTI_AUTOFILL_INPUT_PROPS = {
  autoComplete: 'off',
  autoCorrect: 'off',
  'data-lpignore': 'true',
  'data-1p-ignore': 'true',
  'data-bwignore': 'true',
  'data-form-type': 'other',
} as const;

export const NUMERIC_ANTI_AUTOFILL_PROPS = {
  ...ANTI_AUTOFILL_INPUT_PROPS,
  inputMode: 'numeric' as const,
} as const;

export interface AttributeTargetElement {
  tagName: string;
  getAttribute(name: string): string | null;
  setAttribute(name: string, value: string): void;
  querySelectorAll?(selectors: string): Iterable<AttributeTargetElement>;
}

const GUARD_ATTRS: ReadonlyArray<readonly [string, string]> = [
  ['autocomplete', 'off'],
  ['autocorrect', 'off'],
  ['data-lpignore', 'true'],
  ['data-1p-ignore', 'true'],
  ['data-bwignore', 'true'],
  ['data-form-type', 'other'],
];

export function applyAntiAutofillToElement(el: AttributeTargetElement): void {
  const tag = el.tagName.toUpperCase();
  if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'FORM') return;

  for (const [attr, val] of GUARD_ATTRS) {
    if (tag === 'FORM' && attr === 'autocorrect') continue;
    if (el.getAttribute(attr) !== val) {
      el.setAttribute(attr, val);
    }
  }

  if (tag === 'INPUT') {
    const inputType = (el.getAttribute('type') || 'text').toLowerCase();
    if (inputType === 'number' && !el.getAttribute('inputmode')) {
      el.setAttribute('inputmode', 'numeric');
    }
  }
}

export function applyAntiAutofillToSubtree(root: AttributeTargetElement | ParentNode): void {
  if ('tagName' in root && typeof root.tagName === 'string') {
    applyAntiAutofillToElement(root as AttributeTargetElement);
  }
  if (typeof root.querySelectorAll === 'function') {
    const matches = root.querySelectorAll('input, textarea, form');
    for (const node of matches) {
      applyAntiAutofillToElement(node as unknown as AttributeTargetElement);
    }
  }
}
