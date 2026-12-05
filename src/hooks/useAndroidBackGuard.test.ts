import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DOUBLE_SWIPE_EXIT_WINDOW_MS,
  resolveBackNavigation,
  shouldArmGuard,
  type BackLayerEntry,
} from './useAndroidBackGuard';

function makeLayer(
  id: string,
  tier: 'overlay' | 'subview',
  priority: number,
  order: number
): BackLayerEntry {
  return {
    id,
    tier,
    priority,
    order,
    onHandle: () => {},
  };
}

test('shouldArmGuard detects missing or non-sentinel history state', () => {
  assert.equal(shouldArmGuard(null), true);
  assert.equal(shouldArmGuard(undefined), true);
  assert.equal(shouldArmGuard({}), true);
  assert.equal(shouldArmGuard({ qalamiGuard: false }), true);
  assert.equal(shouldArmGuard({ qalamiGuard: true }), false);
});

test('Priority 1 closes topmost overlay before any subview', () => {
  const layers: BackLayerEntry[] = [
    makeLayer('editor-paper', 'subview', 10, 1),
    makeLayer('notebook-modal', 'overlay', 45, 2),
    makeLayer('color-palette-20', 'overlay', 55, 3),
  ];

  const first = resolveBackNavigation({
    layers,
    lastBackTimestamp: 0,
    now: 5000,
  });
  assert.equal(first.type, 'overlay');
  if (first.type === 'overlay') {
    assert.equal(first.entry.id, 'color-palette-20');
  }

  // Tie-break by registration order when priority is equal
  const tied = resolveBackNavigation({
    layers: [
      makeLayer('modal-a', 'overlay', 50, 4),
      makeLayer('modal-b', 'overlay', 50, 7),
    ],
    lastBackTimestamp: 0,
    now: 6000,
  });
  assert.equal(tied.type, 'overlay');
  if (tied.type === 'overlay') {
    assert.equal(tied.entry.id, 'modal-b');
  }
});

test('Priority 2 exits active paper or nested subview when no overlay is open', () => {
  const layers: BackLayerEntry[] = [
    makeLayer('notebooks-detail', 'subview', 10, 1),
    makeLayer('notebooks-world-subsection', 'subview', 20, 2),
  ];

  const step1 = resolveBackNavigation({
    layers,
    lastBackTimestamp: 0,
    now: 10000,
  });
  assert.equal(step1.type, 'subview');
  if (step1.type === 'subview') {
    assert.equal(step1.entry.id, 'notebooks-world-subsection');
  }

  const step2 = resolveBackNavigation({
    layers: [layers[0]],
    lastBackTimestamp: 0,
    now: 10500,
  });
  assert.equal(step2.type, 'subview');
  if (step2.type === 'subview') {
    assert.equal(step2.entry.id, 'notebooks-detail');
  }
});

test('Priority 3 enforces double-swipe to exit within 2200ms on root screen', () => {
  // First back swipe -> toast
  const first = resolveBackNavigation({
    layers: [],
    lastBackTimestamp: 0,
    now: 10000,
  });
  assert.deepEqual(first, { type: 'toast', nextTimestamp: 10000 });

  // Second back swipe within 2200ms -> exit
  const secondFast = resolveBackNavigation({
    layers: [],
    lastBackTimestamp: 10000,
    now: 10000 + DOUBLE_SWIPE_EXIT_WINDOW_MS - 200,
  });
  assert.deepEqual(secondFast, { type: 'exit', nextTimestamp: 0 });

  // Second back swipe after 2200ms -> resets to fresh toast
  const secondSlow = resolveBackNavigation({
    layers: [],
    lastBackTimestamp: 10000,
    now: 10000 + DOUBLE_SWIPE_EXIT_WINDOW_MS,
  });
  assert.deepEqual(secondSlow, { type: 'toast', nextTimestamp: 12200 });
});
