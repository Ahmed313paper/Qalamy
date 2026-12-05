import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  NOTEBOOK_ACCENTS,
  NOTEBOOK_COLORS,
  getInlineNotebookColors,
  resolveNotebookAccent,
} from './themes.ts';
import {
  applyAntiAutofillToElement,
  applyAntiAutofillToSubtree,
  type AttributeTargetElement,
} from './autofillGuard.ts';

function createStubElement(
  tagName: string,
  initialAttrs: Record<string, string> = {},
  children: AttributeTargetElement[] = []
): AttributeTargetElement & { attrs: Record<string, string> } {
  const attrs: Record<string, string> = { ...initialAttrs };
  return {
    tagName,
    attrs,
    getAttribute(name: string) {
      return Object.prototype.hasOwnProperty.call(attrs, name) ? attrs[name] : null;
    },
    setAttribute(name: string, value: string) {
      attrs[name] = value;
    },
    querySelectorAll() {
      return children;
    },
  };
}

describe('NOTEBOOK_COLORS 20-color palette & inline helper', () => {
  it('provides exactly 20 curated unique colors with valid hex tokens', () => {
    assert.equal(NOTEBOOK_COLORS.length, 20);
    const ids = new Set(NOTEBOOK_COLORS.map((c) => c.id));
    const hexes = new Set(NOTEBOOK_COLORS.map((c) => c.hex));
    assert.equal(ids.size, 20);
    assert.equal(hexes.size, 20);
    assert.equal(NOTEBOOK_COLORS[0].id, 'sapphire');
    assert.equal(NOTEBOOK_COLORS[0].hex, '#2563EB');
    assert.equal(NOTEBOOK_COLORS[1].hex, '#00B87C');
    assert.equal(NOTEBOOK_COLORS[2].hex, '#FFB800');
    assert.equal(NOTEBOOK_COLORS[3].hex, '#E60026');
  });

  it('keeps the first 4 colors inline when selecting any of colors 1-4', () => {
    const inline = getInlineNotebookColors('gold');
    assert.equal(inline.length, 4);
    assert.deepEqual(
      inline.map((c) => c.id),
      ['sapphire', 'emerald', 'gold', 'crimson']
    );
  });

  it('swaps selected color from indices 5-20 into the 4th visible slot', () => {
    const inline = getInlineNotebookColors('amber');
    assert.equal(inline.length, 4);
    assert.deepEqual(
      inline.map((c) => c.id),
      ['sapphire', 'emerald', 'gold', 'amber']
    );
    assert.equal(inline[3].hex, '#D97706');
  });

  it('resolves legacy charcoal and sand accents cleanly without returning undefined', () => {
    assert.equal(NOTEBOOK_ACCENTS.charcoal.bar, '#5A6270');
    assert.equal(resolveNotebookAccent('sand').bar, '#A88255');
    assert.equal(resolveNotebookAccent('non-existent').bar, '#2563EB');

    const legacyInline = getInlineNotebookColors('sand');
    assert.equal(legacyInline.length, 4);
    assert.equal(legacyInline[3].id, 'sand');
  });
});

describe('autofillGuard helpers', () => {
  it('enforces anti-autofill attributes on inputs, textareas, and forms', () => {
    const textInput = createStubElement('input', { type: 'text' });
    const numInput = createStubElement('input', { type: 'number' });
    const textarea = createStubElement('textarea');
    const form = createStubElement('form', {}, [textInput, numInput, textarea]);

    applyAntiAutofillToSubtree(form);

    assert.equal(textInput.attrs['autocomplete'], 'off');
    assert.equal(textInput.attrs['autocorrect'], 'off');
    assert.equal(textInput.attrs['data-lpignore'], 'true');
    assert.equal(textInput.attrs['data-1p-ignore'], 'true');
    assert.equal(textInput.attrs['data-bwignore'], 'true');
    assert.equal(textInput.attrs['data-form-type'], 'other');
    assert.equal(textInput.attrs['inputmode'], undefined);

    assert.equal(numInput.attrs['autocomplete'], 'off');
    assert.equal(numInput.attrs['inputmode'], 'numeric');

    assert.equal(textarea.attrs['autocomplete'], 'off');
    assert.equal(textarea.attrs['data-bwignore'], 'true');

    assert.equal(form.attrs['autocomplete'], 'off');
    assert.equal(form.attrs['data-form-type'], 'other');
  });

  it('ignores non-form elements cleanly', () => {
    const div = createStubElement('div');
    applyAntiAutofillToElement(div);
    assert.deepEqual(div.attrs, {});
  });
});
