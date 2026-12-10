const NON_TEXT_INPUT_TYPES = new Set([
  'checkbox',
  'radio',
  'range',
  'button',
  'submit',
  'reset',
  'file',
  'color',
  'image',
  'hidden',
]);

export interface SelectionNodeLike {
  nodeType?: number;
  tagName?: string;
  type?: string;
  isContentEditable?: boolean;
  classList?: { contains(token: string): boolean };
  getAttribute?(name: string): string | null;
  parentElement?: SelectionNodeLike | null;
}

function resolveElement(target: SelectionNodeLike | null | undefined): SelectionNodeLike | null {
  if (!target) return null;
  // Text node (nodeType === 3) or non-element node: climb to parentElement
  if (typeof target.tagName !== 'string' || target.nodeType === 3) {
    return target.parentElement ?? null;
  }
  return target;
}

function isTextInputElement(el: SelectionNodeLike): boolean {
  const tag = (el.tagName || '').toUpperCase();
  if (tag === 'TEXTAREA') return true;
  if (tag !== 'INPUT') return false;
  const rawType = (el.type ?? el.getAttribute?.('type') ?? 'text').toLowerCase();
  return !NON_TEXT_INPUT_TYPES.has(rawType);
}

function isContentEditableElement(el: SelectionNodeLike): boolean {
  if (el.isContentEditable) return true;
  const attr = el.getAttribute?.('contenteditable');
  return attr === '' || attr === 'true';
}

function isProseEditorContainer(el: SelectionNodeLike): boolean {
  if (el.classList?.contains('qalami-prose')) return true;
  const classAttr = el.getAttribute?.('class');
  if (!classAttr) return false;
  return classAttr.split(/\s+/).includes('qalami-prose');
}

/**
 * MIVRA Rule 11:
 * Selection & native text callouts are strictly allowed ONLY inside text inputs,
 * textareas, contentEditable editors, and `.qalami-prose` text nodes/elements
 * (excluding embedded images). All UI shell cards, headers, stats counters,
 * settings rows, and the MIVRA footer card remain strictly non-selectable.
 */
export function isSelectionAllowedTarget(
  target: SelectionNodeLike | null | undefined
): boolean {
  const el = resolveElement(target);
  if (!el) return false;

  const tag = (el.tagName || '').toUpperCase();
  if (tag === 'IMG' || tag === 'SVG' || tag === 'PATH') {
    return false;
  }

  if (isTextInputElement(el)) {
    return true;
  }

  let current: SelectionNodeLike | null | undefined = el;
  while (current) {
    if (isContentEditableElement(current) || isProseEditorContainer(current)) {
      return true;
    }
    current = current.parentElement;
  }

  return false;
}

export function shouldBlockShellContextMenu(
  target: SelectionNodeLike | null | undefined
): boolean {
  return !isSelectionAllowedTarget(target);
}
