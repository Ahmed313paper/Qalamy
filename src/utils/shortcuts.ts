import type { ToolbarToolId } from '../types/qalami';

export type EditorShortcutId =
  | 'undo'
  | 'redo'
  | 'find'
  | 'replace'
  | 'bold'
  | 'italic'
  | 'underline'
  | 'strike'
  | 'h1'
  | 'h2'
  | 'h3'
  | 'bulletList'
  | 'orderedList'
  | 'checklist'
  | 'blockquote'
  | 'clearFormat'
  | 'toggleMode'
  | 'focusMode'
  | 'paperTasks'
  | 'saveLocal'
  | 'openMixer'
  | 'toggleAudio'
  | 'shortcutsModal'
  | 'escape';

export type ShortcutGroup = 'editing' | 'navigation' | 'soundscapes';

export interface ShortcutDefinition {
  id: EditorShortcutId;
  group: ShortcutGroup;
  toolbarTool?: ToolbarToolId;
  /** Portable key label using "Mod" placeholder for Ctrl / Cmd */
  comboTemplate: string;
}

export const EDITOR_SHORTCUTS: ShortcutDefinition[] = [
  // Editing & Formatting
  { id: 'undo', group: 'editing', toolbarTool: 'undo', comboTemplate: 'Mod+Z' },
  { id: 'redo', group: 'editing', toolbarTool: 'redo', comboTemplate: 'Mod+Y / Mod+Shift+Z' },
  { id: 'find', group: 'editing', toolbarTool: 'findReplace', comboTemplate: 'Mod+F' },
  { id: 'replace', group: 'editing', comboTemplate: 'Mod+H' },
  { id: 'bold', group: 'editing', toolbarTool: 'bold', comboTemplate: 'Mod+B' },
  { id: 'italic', group: 'editing', toolbarTool: 'italic', comboTemplate: 'Mod+I' },
  { id: 'underline', group: 'editing', toolbarTool: 'underline', comboTemplate: 'Mod+U' },
  { id: 'strike', group: 'editing', toolbarTool: 'strike', comboTemplate: 'Mod+Shift+S' },
  { id: 'h1', group: 'editing', toolbarTool: 'h1', comboTemplate: 'Mod+Alt+1' },
  { id: 'h2', group: 'editing', toolbarTool: 'h2', comboTemplate: 'Mod+Alt+2' },
  { id: 'h3', group: 'editing', toolbarTool: 'h3', comboTemplate: 'Mod+Alt+3' },
  { id: 'bulletList', group: 'editing', toolbarTool: 'bulletList', comboTemplate: 'Mod+Shift+8' },
  { id: 'orderedList', group: 'editing', toolbarTool: 'orderedList', comboTemplate: 'Mod+Shift+7' },
  { id: 'checklist', group: 'editing', toolbarTool: 'checklist', comboTemplate: 'Mod+Shift+9' },
  { id: 'blockquote', group: 'editing', toolbarTool: 'blockquote', comboTemplate: 'Mod+Shift+Q' },
  { id: 'clearFormat', group: 'editing', toolbarTool: 'clearFormat', comboTemplate: 'Mod+\\' },

  // Navigation & Modes
  { id: 'toggleMode', group: 'navigation', comboTemplate: 'Mod+E' },
  { id: 'focusMode', group: 'navigation', toolbarTool: 'focusMode', comboTemplate: 'Mod+Shift+F' },
  { id: 'paperTasks', group: 'navigation', comboTemplate: 'Mod+Shift+T' },
  { id: 'shortcutsModal', group: 'navigation', comboTemplate: 'Mod+/' },
  { id: 'escape', group: 'navigation', comboTemplate: 'Esc' },

  // Soundscapes & Saving
  { id: 'saveLocal', group: 'soundscapes', comboTemplate: 'Mod+S' },
  { id: 'openMixer', group: 'soundscapes', comboTemplate: 'Mod+Shift+M' },
  { id: 'toggleAudio', group: 'soundscapes', comboTemplate: 'Alt+M' },
];

export function isMacLikePlatform(platformStr?: string): boolean {
  const source =
    platformStr ??
    (typeof navigator !== 'undefined'
      ? navigator.platform || navigator.userAgent || ''
      : '');
  return /mac|iphone|ipad|ipod/i.test(source);
}

export function formatShortcutCombo(template: string, isMac = isMacLikePlatform()): string {
  const modLabel = isMac ? '⌘' : 'Ctrl';
  const altLabel = isMac ? '⌥' : 'Alt';
  return template.replace(/\bMod\b/g, modLabel).replace(/\bAlt\b/g, altLabel);
}

export function getToolbarToolShortcutHint(
  toolId: ToolbarToolId,
  isMac = isMacLikePlatform()
): string | null {
  const found = EDITOR_SHORTCUTS.find((s) => s.toolbarTool === toolId);
  if (!found) return null;
  // Use primary concise combo when multiple are listed
  const primary = found.comboTemplate.split(' / ')[0];
  return formatShortcutCombo(primary, isMac);
}

export interface ShortcutKeyEventLike {
  key: string;
  code?: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}

export function matchEditorShortcut(ev: ShortcutKeyEventLike): EditorShortcutId | null {
  const key = (ev.key || '').toLowerCase();
  const code = ev.code || '';
  const mod = ev.ctrlKey || ev.metaKey;

  if (key === 'escape' || code === 'Escape') {
    if (!mod && !ev.altKey && !ev.shiftKey) return 'escape';
  }

  // Alt+M (no Ctrl/Cmd, no Shift)
  if (!mod && ev.altKey && !ev.shiftKey && (key === 'm' || code === 'KeyM')) {
    return 'toggleAudio';
  }

  if (!mod) return null;

  // Mod+Alt+1 / 2 / 3
  if (ev.altKey && !ev.shiftKey) {
    if (key === '1' || code === 'Digit1') return 'h1';
    if (key === '2' || code === 'Digit2') return 'h2';
    if (key === '3' || code === 'Digit3') return 'h3';
    return null;
  }

  if (ev.altKey) return null;

  // Mod+Shift+*
  if (ev.shiftKey) {
    if (key === 'z' || code === 'KeyZ') return 'redo';
    if (key === 's' || code === 'KeyS') return 'strike';
    if (key === '8' || key === '*' || code === 'Digit8') return 'bulletList';
    if (key === '7' || key === '&' || code === 'Digit7') return 'orderedList';
    if (key === '9' || key === '(' || code === 'Digit9') return 'checklist';
    if (key === 'q' || code === 'KeyQ') return 'blockquote';
    if (key === 'f' || code === 'KeyF') return 'focusMode';
    if (key === 'm' || code === 'KeyM') return 'openMixer';
    if (key === 't' || code === 'KeyT') return 'paperTasks';
    return null;
  }

  // Mod+<key> without Shift/Alt
  if (key === 'z' || code === 'KeyZ') return 'undo';
  if (key === 'y' || code === 'KeyY') return 'redo';
  if (key === 'f' || code === 'KeyF') return 'find';
  if (key === 'h' || code === 'KeyH') return 'replace';
  if (key === 'b' || code === 'KeyB') return 'bold';
  if (key === 'i' || code === 'KeyI') return 'italic';
  if (key === 'u' || code === 'KeyU') return 'underline';
  if (key === 'e' || code === 'KeyE') return 'toggleMode';
  if (key === 's' || code === 'KeyS') return 'saveLocal';
  if (key === '\\' || code === 'Backslash') return 'clearFormat';
  if (key === '/' || key === '?' || code === 'Slash') return 'shortcutsModal';

  return null;
}
