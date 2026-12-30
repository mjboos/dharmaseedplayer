const EDGE = 56; // px from the list's top/bottom where dragging scrolls it
const MAX_SCROLL_STEP = 14; // px per frame
const MIN_MOVE = 8; // px towards an edge before it scrolls, so a tap near it does nothing

/**
 * Lets the children of a scrollable list be reordered by dragging their handles,
 * by touch or mouse, or with the arrow keys while a handle is focused.
 *
 * Handles need `touch-action: none`, so that a touch there drags instead of scrolling.
 * The moved element is repositioned in the DOM, then `onMove(item, toIndex)` is called.
 */
export function makeReorderable(listEl, { handleSelector, onMove }) {
  let drag = null;

  function itemOf(target) {
    const handle = target.closest(handleSelector);
    let item = handle;
    while (item && item.parentElement !== listEl) item = item.parentElement;
    return item;
  }

  function moveTo(item, toIndex) {
    const others = [...listEl.children].filter((el) => el !== item);
    listEl.insertBefore(item, others[toIndex] || null);
    onMove(item, toIndex);
  }

  function update() {
    const { rows, from } = drag;
    const row = rows[from];
    const last = rows[rows.length - 1];

    // Follow the pointer, but stay within the list
    const wanted = drag.y - drag.startY + listEl.scrollTop - drag.startScroll;
    const offset = Math.min(last.bottom - row.bottom, Math.max(rows[0].top - row.top, wanted));

    // A row gives way once the dragged one covers its middle
    let to = from;
    while (to > 0 && row.top + offset < rows[to - 1].middle) to--;
    while (to < rows.length - 1 && row.bottom + offset > rows[to + 1].middle) to++;
    drag.to = to;

    const height = row.bottom - row.top;
    rows.forEach(({ el }, i) => {
      let shift = 0;
      if (i === from) shift = offset;
      else if (i > from && i <= to) shift = -height;
      else if (i < from && i >= to) shift = height;
      el.style.transform = shift ? `translateY(${shift}px)` : "";
    });
  }

  function autoScroll() {
    if (!drag) return;
    const { top, bottom } = listEl.getBoundingClientRect();
    const past = Math.min(0, drag.y - top - EDGE) + Math.max(0, drag.y - bottom + EDGE);
    const moved = drag.y - drag.startY;
    if (past && Math.abs(moved) > MIN_MOVE && Math.sign(moved) === Math.sign(past)) {
      listEl.scrollTop += Math.max(-1, Math.min(1, past / EDGE)) * MAX_SCROLL_STEP;
      update();
    }
    drag.frame = requestAnimationFrame(autoScroll);
  }

  function finish(commit) {
    const { rows, from, to, frame } = drag;
    drag = null;
    cancelAnimationFrame(frame);
    listEl.classList.remove("reordering");
    for (const { el } of rows) el.style.transform = "";
    const item = rows[from].el;
    item.classList.remove("dragging");
    // The list may have been re-rendered during the drag
    if (commit && to !== from && item.parentElement === listEl) moveTo(item, to);
  }

  listEl.addEventListener("pointerdown", (e) => {
    if (drag || e.button !== 0) return;
    const item = itemOf(e.target);
    if (!item) return;
    const rows = [...listEl.children].map((el) => {
      const { top, bottom } = el.getBoundingClientRect();
      return { el, top, bottom, middle: (top + bottom) / 2 };
    });
    const from = rows.findIndex((r) => r.el === item);
    drag = {
      pointerId: e.pointerId,
      rows,
      from,
      to: from,
      startY: e.clientY,
      y: e.clientY,
      startScroll: listEl.scrollTop,
    };
    listEl.setPointerCapture(e.pointerId);
    listEl.classList.add("reordering");
    item.classList.add("dragging");
    drag.frame = requestAnimationFrame(autoScroll);
  });

  listEl.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.pointerId) return;
    drag.y = e.clientY;
    update();
  });

  listEl.addEventListener("pointerup", (e) => {
    if (drag && e.pointerId === drag.pointerId) finish(true);
  });

  listEl.addEventListener("pointercancel", (e) => {
    if (drag && e.pointerId === drag.pointerId) finish(false);
  });

  listEl.addEventListener("keydown", (e) => {
    const step = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0;
    const item = step && !drag && itemOf(e.target);
    if (!item) return;
    e.preventDefault();
    const to = [...listEl.children].indexOf(item) + step;
    if (to < 0 || to >= listEl.children.length) return;
    moveTo(item, to);
    e.target.focus(); // moving the element in the DOM drops focus
  });
}
