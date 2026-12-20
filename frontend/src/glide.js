// Ease discrete mouse-wheel notches, keeping native trackpad momentum,
// pinch zoom, keyboard navigation and scrolling inside controls.
export function wheelGlide(onScroll, request) {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let moving = false,
    target,
    position,
    start,
    time,
    duration,
    elapsed;
  function stop() {
    moving = false;
  }
  function advance(now) {
    if (!moving) return;
    if (reduced.matches || Math.abs(scrollY - position) > 1.5) return stop();
    elapsed += Math.min(34, Math.max(0, now - time));
    time = now;
    const t = Math.min(1, elapsed / duration);
    position = start + (target - start) * (1 - (1 - t) ** 3);
    window.scrollTo({ top: position, behavior: "instant" });
    onScroll();
    moving = t < 1;
    if (moving) request();
  }
  function wheel(event) {
    const { deltaMode, deltaY, deltaX, ctrlKey, altKey, shiftKey, metaKey } =
      event;
    if (
      !event.cancelable ||
      event.defaultPrevented ||
      reduced.matches ||
      ctrlKey ||
      altKey ||
      shiftKey ||
      metaKey ||
      deltaX ||
      !deltaY ||
      (deltaMode === 0 &&
        (Math.abs(deltaY) < 80 || !Number.isInteger(deltaY))) ||
      event.target.closest?.("dialog,textarea,select,input,[contenteditable]")
    )
      return stop();
    for (
      let node = event.target;
      node instanceof HTMLElement && node !== document.body;
      node = node.parentElement
    ) {
      if (
        node.scrollHeight > node.clientHeight &&
        /auto|scroll/.test(getComputedStyle(node).overflowY)
      )
        return stop();
    }
    const delta =
      deltaY * (deltaMode === 1 ? 32 : deltaMode === 2 ? innerHeight : 1);
    start = position = scrollY;
    // An opposite notch reverses immediately with no residual travel.
    const from = moving && (target - position) * delta > 0 ? target : position;
    target = Math.max(
      0,
      Math.min(
        document.documentElement.scrollHeight - innerHeight,
        from + delta,
      ),
    );
    if (target === start) return stop();
    event.preventDefault();
    if (!moving) time = performance.now();
    elapsed = 0;
    duration = Math.min(380, 205 + Math.abs(target - position) * 0.25);
    moving = true;
    request();
  }
  const cancelOn = ["keydown", "pointerdown", "touchstart", "resize"];
  for (const type of cancelOn)
    window.addEventListener(type, stop, { passive: true });
  window.addEventListener("wheel", wheel, { passive: false });
  return {
    advance,
    destroy() {
      stop();
      for (const type of cancelOn) window.removeEventListener(type, stop);
      window.removeEventListener("wheel", wheel);
    },
  };
}
