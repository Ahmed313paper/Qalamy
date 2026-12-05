import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatShortcutCombo,
  getToolbarToolShortcutHint,
  isMacLikePlatform,
  matchEditorShortcut,
} from './shortcuts';

test('matchEditorShortcut accurately distinguishes Ctrl+S, Ctrl+Shift+S, and physical Arabic layout keys', () => {
  assert.equal(
    matchEditorShortcut({ key: 's', code: 'KeyS', ctrlKey: true, metaKey: false, shiftKey: false, altKey: false }),
    'saveLocal'
  );
  assert.equal(
    matchEditorShortcut({ key: 's', code: 'KeyS', ctrlKey: true, metaKey: false, shiftKey: true, altKey: false }),
    'strike'
  );
  // Arabic layout physical key 'KeyB' sends Arabic character as `key`, `code` stays 'KeyB'
  assert.equal(
    matchEditorShortcut({ key: 'لا', code: 'KeyB', ctrlKey: true, metaKey: false, shiftKey: false, altKey: false }),
    'bold'
  );
});

test('matchEditorShortcut covers headings, lists, find/replace, mode toggles, and soundscapes', () => {
  assert.equal(
    matchEditorShortcut({ key: '1', code: 'Digit1', ctrlKey: false, metaKey: true, shiftKey: false, altKey: true }),
    'h1'
  );
  assert.equal(
    matchEditorShortcut({ key: '2', code: 'Digit2', ctrlKey: true, metaKey: false, shiftKey: false, altKey: true }),
    'h2'
  );
  assert.equal(
    matchEditorShortcut({ key: '3', code: 'Digit3', ctrlKey: true, metaKey: false, shiftKey: false, altKey: true }),
    'h3'
  );
  assert.equal(
    matchEditorShortcut({ key: '8', code: 'Digit8', ctrlKey: true, metaKey: false, shiftKey: true, altKey: false }),
    'bulletList'
  );
  assert.equal(
    matchEditorShortcut({ key: '7', code: 'Digit7', ctrlKey: true, metaKey: false, shiftKey: true, altKey: false }),
    'orderedList'
  );
  assert.equal(
    matchEditorShortcut({ key: '9', code: 'Digit9', ctrlKey: true, metaKey: false, shiftKey: true, altKey: false }),
    'checklist'
  );
  assert.equal(
    matchEditorShortcut({ key: 'q', code: 'KeyQ', ctrlKey: true, metaKey: false, shiftKey: true, altKey: false }),
    'blockquote'
  );
  assert.equal(
    matchEditorShortcut({ key: '\\', code: 'Backslash', ctrlKey: true, metaKey: false, shiftKey: false, altKey: false }),
    'clearFormat'
  );
  assert.equal(
    matchEditorShortcut({ key: 'e', code: 'KeyE', ctrlKey: true, metaKey: false, shiftKey: false, altKey: false }),
    'toggleMode'
  );
  assert.equal(
    matchEditorShortcut({ key: 'f', code: 'KeyF', ctrlKey: true, metaKey: false, shiftKey: true, altKey: false }),
    'focusMode'
  );
  assert.equal(
    matchEditorShortcut({ key: 'f', code: 'KeyF', ctrlKey: true, metaKey: false, shiftKey: false, altKey: false }),
    'find'
  );
  assert.equal(
    matchEditorShortcut({ key: 'h', code: 'KeyH', ctrlKey: true, metaKey: false, shiftKey: false, altKey: false }),
    'replace'
  );
  assert.equal(
    matchEditorShortcut({ key: 'm', code: 'KeyM', ctrlKey: true, metaKey: false, shiftKey: true, altKey: false }),
    'openMixer'
  );
  assert.equal(
    matchEditorShortcut({ key: 'm', code: 'KeyM', ctrlKey: false, metaKey: false, shiftKey: false, altKey: true }),
    'toggleAudio'
  );
  assert.equal(
    matchEditorShortcut({ key: 't', code: 'KeyT', ctrlKey: true, metaKey: false, shiftKey: true, altKey: false }),
    'paperTasks'
  );
  assert.equal(
    matchEditorShortcut({ key: '/', code: 'Slash', ctrlKey: true, metaKey: false, shiftKey: false, altKey: false }),
    'shortcutsModal'
  );
  assert.equal(
    matchEditorShortcut({ key: 'Escape', code: 'Escape', ctrlKey: false, metaKey: false, shiftKey: false, altKey: false }),
    'escape'
  );
});

test('OS-aware formatting renders Ctrl on Windows/Linux and Command symbol on macOS', () => {
  assert.equal(isMacLikePlatform('MacIntel'), true);
  assert.equal(isMacLikePlatform('Win32'), false);
  assert.equal(formatShortcutCombo('Mod+Alt+1', false), 'Ctrl+Alt+1');
  assert.equal(formatShortcutCombo('Mod+Alt+1', true), '⌘+⌥+1');
  assert.equal(getToolbarToolShortcutHint('findReplace', false), 'Ctrl+F');
  assert.equal(getToolbarToolShortcutHint('redo', false), 'Ctrl+Y');
  assert.equal(getToolbarToolShortcutHint('smartBrackets', false), null);
});
