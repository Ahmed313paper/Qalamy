import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isSelectionAllowedTarget,
  shouldBlockShellContextMenu,
  type SelectionNodeLike,
} from './selectionGuard';

function makeEl(
  tagName: string,
  opts: Partial<SelectionNodeLike> & { attrs?: Record<string, string> } = {}
): SelectionNodeLike {
  const attrs = opts.attrs ?? {};
  return {
    nodeType: 1,
    tagName,
    type: opts.type,
    isContentEditable: opts.isContentEditable,
    classList: opts.classList,
    parentElement: opts.parentElement ?? null,
    getAttribute: (name: string) => attrs[name] ?? null,
  };
}

test('allows selection in text-like inputs and textareas', () => {
  assert.equal(isSelectionAllowedTarget(makeEl('INPUT', { type: 'text' })), true);
  assert.equal(isSelectionAllowedTarget(makeEl('INPUT', { type: 'search' })), true);
  assert.equal(isSelectionAllowedTarget(makeEl('INPUT', { type: 'number' })), true);
  assert.equal(isSelectionAllowedTarget(makeEl('INPUT')), true);
  assert.equal(isSelectionAllowedTarget(makeEl('TEXTAREA')), true);
});

test('blocks selection on non-text inputs (checkbox, range, file, radio, button)', () => {
  assert.equal(isSelectionAllowedTarget(makeEl('INPUT', { type: 'checkbox' })), false);
  assert.equal(isSelectionAllowedTarget(makeEl('INPUT', { type: 'radio' })), false);
  assert.equal(isSelectionAllowedTarget(makeEl('INPUT', { type: 'range' })), false);
  assert.equal(isSelectionAllowedTarget(makeEl('INPUT', { type: 'file' })), false);
  assert.equal(isSelectionAllowedTarget(makeEl('INPUT', { type: 'button' })), false);
});

test('allows selection inside contentEditable and .qalami-prose including text nodes', () => {
  const editor = makeEl('DIV', {
    isContentEditable: true,
    attrs: { class: 'qalami-prose min-h-[55vh]', contenteditable: 'true' },
  });
  const paragraph = makeEl('P', { parentElement: editor });
  const textNode: SelectionNodeLike = { nodeType: 3, parentElement: paragraph };

  assert.equal(isSelectionAllowedTarget(editor), true);
  assert.equal(isSelectionAllowedTarget(paragraph), true);
  assert.equal(isSelectionAllowedTarget(textNode), true);

  // Reading-mode .qalami-prose without contentEditable still allows prose selection
  const readerProse = makeEl('DIV', {
    isContentEditable: false,
    attrs: { class: 'qalami-prose min-h-[55vh]' },
  });
  const readerSpan = makeEl('SPAN', { parentElement: readerProse });
  assert.equal(isSelectionAllowedTarget(readerSpan), true);

  // Embedded image inside prose remains non-selectable / no image callout
  const proseImg = makeEl('IMG', { parentElement: editor });
  assert.equal(isSelectionAllowedTarget(proseImg), false);
});

test('blocks selection & shell context menu on UI cards, stats, headers, settings rows, and MIRVA footer', () => {
  const root = makeEl('DIV', { attrs: { id: 'root' } });
  const header = makeEl('HEADER', { parentElement: root });
  const card = makeEl('BUTTON', { parentElement: root });
  const statCounter = makeEl('SPAN', { parentElement: card });
  const footer = makeEl('FOOTER', { parentElement: root });
  const mirvaLogo = makeEl('IMG', { parentElement: footer });
  const textInFooter: SelectionNodeLike = { nodeType: 3, parentElement: footer };

  assert.equal(shouldBlockShellContextMenu(header), true);
  assert.equal(shouldBlockShellContextMenu(card), true);
  assert.equal(shouldBlockShellContextMenu(statCounter), true);
  assert.equal(shouldBlockShellContextMenu(footer), true);
  assert.equal(shouldBlockShellContextMenu(mirvaLogo), true);
  assert.equal(shouldBlockShellContextMenu(textInFooter), true);
  assert.equal(shouldBlockShellContextMenu(null), true);

  const searchInput = makeEl('INPUT', { type: 'search', parentElement: header });
  assert.equal(shouldBlockShellContextMenu(searchInput), false);
});
