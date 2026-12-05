import { useEffect, useRef } from 'react';
import { type EditorShortcutId, matchEditorShortcut } from '../utils/shortcuts';

interface UseEditorShortcutsOptions {
  enabled: boolean;
  isEditing: boolean;
  readOnlyLock: boolean;
  onShortcut: (id: EditorShortcutId) => boolean | void;
}

const FORMATTING_SHORTCUTS = new Set<EditorShortcutId>([
  'bold',
  'italic',
  'underline',
  'strike',
  'h1',
  'h2',
  'h3',
  'bulletList',
  'orderedList',
  'checklist',
  'blockquote',
  'clearFormat',
]);

export function useEditorShortcuts({
  enabled,
  isEditing,
  readOnlyLock,
  onShortcut,
}: UseEditorShortcutsOptions): void {
  const onShortcutRef = useRef(onShortcut);
  onShortcutRef.current = onShortcut;

  const stateRef = useRef({ enabled, isEditing, readOnlyLock });
  stateRef.current = { enabled, isEditing, readOnlyLock };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const { enabled: isEnabled, isEditing: editing, readOnlyLock: locked } = stateRef.current;
      if (!isEnabled || e.isComposing) return;

      const shortcutId = matchEditorShortcut(e);
      if (!shortcutId) return;

      const target = e.target as HTMLElement | null;
      const isTextInput =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement;

      // Preserve native Undo/Redo inside standard inputs (Title, Find, Rename, etc.)
      if ((shortcutId === 'undo' || shortcutId === 'redo') && (isTextInput || !editing || locked)) {
        return;
      }

      if (FORMATTING_SHORTCUTS.has(shortcutId)) {
        if (!editing || locked || isTextInput) return;
      }

      const handled = onShortcutRef.current(shortcutId);
      if (handled !== false) {
        e.preventDefault();
        e.stopPropagation();
      }
    };

    window.addEventListener('keydown', handleKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', handleKeyDown, { capture: true });
  }, []);
}
