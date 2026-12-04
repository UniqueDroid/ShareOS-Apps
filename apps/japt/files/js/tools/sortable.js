// Reordering by drag & drop and keyboard (Ctrl+arrow keys) for card grids.

/**
 * container: element whose direct children are cards with data-index.
 * opts.selected(): Set of selected indices (optional, otherwise only the dragged card)
 * opts.move(indices, insertBefore): moves the entries in the data model and re-renders
 */
export function makeSortable(container, opts) {
  let dragging = null;
  const marker = document.createElement('div');
  marker.className = 'drop-marker';

  const cardFrom = (e) => e.target.closest?.('[data-index]');

  container.addEventListener('dragstart', (e) => {
    const card = cardFrom(e);
    if (!card) return;
    const i = +card.dataset.index;
    const sel = opts.selected?.();
    dragging = sel && sel.has(i) ? [...sel].sort((a, b) => a - b) : [i];
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('application/x-japt-reorder', dragging.join(','));
    card.classList.add('dragging');
  });

  container.addEventListener('dragend', () => {
    dragging = null;
    marker.remove();
    container.querySelectorAll('.dragging').forEach((c) => c.classList.remove('dragging'));
  });

  const targetIndex = (e) => {
    const cards = [...container.querySelectorAll(':scope > [data-index]')];
    let best = cards.length, bestDist = Infinity;
    for (const c of cards) {
      const r = c.getBoundingClientRect();
      if (e.clientY < r.top - 8 || e.clientY > r.bottom + 8) continue;
      const mid = r.left + r.width / 2;
      const d = Math.abs(e.clientX - mid);
      if (d < bestDist) { bestDist = d; best = e.clientX < mid ? +c.dataset.index : +c.dataset.index + 1; }
    }
    if (bestDist === Infinity) {
      // below all cards: to the end; above: to the start
      const first = cards[0]?.getBoundingClientRect();
      best = first && e.clientY < first.top ? 0 : cards.length;
    }
    return best;
  };

  container.addEventListener('dragover', (e) => {
    if (!dragging) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    const at = targetIndex(e);
    const cards = container.querySelectorAll(':scope > [data-index]');
    if (at < cards.length) container.insertBefore(marker, cards[at]);
    else container.append(marker);
  });

  container.addEventListener('drop', (e) => {
    if (!dragging) return;
    e.preventDefault();
    e.stopPropagation();
    const at = targetIndex(e);
    const moved = dragging;
    dragging = null;
    marker.remove();
    opts.move(moved, at);
  });

  container.addEventListener('keydown', (e) => {
    const card = cardFrom(e);
    if (!card || !(e.ctrlKey || e.metaKey) || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    const i = +card.dataset.index;
    const sel = opts.selected?.();
    const group = sel && sel.has(i) ? [...sel].sort((a, b) => a - b) : [i];
    const dir = e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1;
    const at = dir < 0 ? Math.max(0, group[0] - 1) : Math.min(container.querySelectorAll(':scope > [data-index]').length, group.at(-1) + 2);
    opts.move(group, at, { focus: true });
  });
}

/** Moves array entries (indices) before position insertBefore. Returns their new positions. */
export function moveItems(list, indices, insertBefore) {
  const set = new Set(indices);
  const moving = indices.map((i) => list[i]);
  const before = list.slice(0, insertBefore).filter((_, i) => !set.has(i));
  const after = list.slice(insertBefore).filter((_, i) => !set.has(i + insertBefore));
  const next = [...before, ...moving, ...after];
  list.splice(0, list.length, ...next);
  return moving.map((_, k) => before.length + k);
}
