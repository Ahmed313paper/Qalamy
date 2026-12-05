import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeViewportHeightShrink,
  isEditableTextControl,
  shouldConsiderVirtualKeyboardOpen,
} from './keyboardState';

test('isEditableTextControl identifies text inputs, textareas, and contentEditable while ignoring buttons/dates/ranges', () => {
  assert.equal(isEditableTextControl({ tagName: 'TEXTAREA' }), true);
  assert.equal(isEditableTextControl({ tagName: 'INPUT', type: 'text' }), true);
  assert.equal(isEditableTextControl({ tagName: 'INPUT', type: 'search' }), true);
  assert.equal(isEditableTextControl({ tagName: 'INPUT', type: 'number' }), true);
  assert.equal(isEditableTextControl({ tagName: 'DIV', isContentEditable: true }), true);

  assert.equal(isEditableTextControl({ tagName: 'TEXTAREA', readOnly: true }), false);
  assert.equal(isEditableTextControl({ tagName: 'INPUT', type: 'text', disabled: true }), false);
  assert.equal(isEditableTextControl({ tagName: 'INPUT', type: 'date' }), false);
  assert.equal(isEditableTextControl({ tagName: 'INPUT', type: 'range' }), false);
  assert.equal(isEditableTextControl({ tagName: 'INPUT', type: 'checkbox' }), false);
  assert.equal(isEditableTextControl({ tagName: 'SELECT' }), false);
  assert.equal(isEditableTextControl({ tagName: 'BUTTON' }), false);
  assert.equal(isEditableTextControl(null), false);
});

test('shouldConsiderVirtualKeyboardOpen detects >140px viewport shrink and/or active text focus', () => {
  assert.equal(computeViewportHeightShrink(844, 520), 324);

  // Shrink > 140px triggers even without focus
  assert.equal(
    shouldConsiderVirtualKeyboardOpen({
      baselineHeight: 844,
      currentHeight: 680,
      hasTextFocus: false,
    }),
    true
  );

  // Shrink <= 140px without focus does NOT trigger
  assert.equal(
    shouldConsiderVirtualKeyboardOpen({
      baselineHeight: 844,
      currentHeight: 710,
      hasTextFocus: false,
    }),
    false
  );

  // Active text focus triggers even if browser overlays keyboard without shrinking viewport
  assert.equal(
    shouldConsiderVirtualKeyboardOpen({
      baselineHeight: 844,
      currentHeight: 844,
      hasTextFocus: true,
    }),
    true
  );
});
