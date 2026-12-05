export const VIRTUAL_KEYBOARD_HEIGHT_SHRINK_PX = 140;

const TEXT_INPUT_TYPES = new Set([
  'text',
  'search',
  'email',
  'url',
  'tel',
  'password',
  'number',
]);

export interface EditableElementDescriptor {
  tagName?: string;
  type?: string;
  isContentEditable?: boolean;
  readOnly?: boolean;
  disabled?: boolean;
}

export function isEditableTextControl(
  el: EditableElementDescriptor | null | undefined
): boolean {
  if (!el || el.disabled || el.readOnly) return false;
  if (el.isContentEditable) return true;
  const tag = (el.tagName || '').toUpperCase();
  if (tag === 'TEXTAREA') return true;
  if (tag === 'INPUT') {
    const inputType = (el.type || 'text').toLowerCase();
    return TEXT_INPUT_TYPES.has(inputType);
  }
  return false;
}

export function computeViewportHeightShrink(
  baselineHeight: number,
  currentHeight: number
): number {
  if (!Number.isFinite(baselineHeight) || !Number.isFinite(currentHeight)) return 0;
  return Math.max(0, Math.round(baselineHeight - currentHeight));
}

export function shouldConsiderVirtualKeyboardOpen(params: {
  baselineHeight: number;
  currentHeight: number;
  hasTextFocus: boolean;
  shrinkThresholdPx?: number;
}): boolean {
  const threshold = params.shrinkThresholdPx ?? VIRTUAL_KEYBOARD_HEIGHT_SHRINK_PX;
  const shrink = computeViewportHeightShrink(
    params.baselineHeight,
    params.currentHeight
  );
  if (shrink > threshold) return true;
  return params.hasTextFocus;
}
