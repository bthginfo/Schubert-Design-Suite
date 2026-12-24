/** Reserve the actual remaining viewport without coupling editor geometry to app chrome. */
export function workbenchViewport(node: HTMLElement, active: boolean) {
  let enabled = active;
  let frame = 0;
  let paper: Element | null = null;
  const measure = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      if (!enabled || !node.isConnected || node.classList.contains('is-fullscreen')) return;
      const viewportHeight = window.visualViewport?.height ?? window.innerHeight;
      const bounds = node.getBoundingClientRect();
      const nextPaper = node.querySelector('.drawing-area');
      if (nextPaper !== paper) {
        if (paper) observer.unobserve(paper);
        paper = nextPaper;
        if (paper) observer.observe(paper);
      }
      const controlsHeight = paper ? bounds.height - paper.getBoundingClientRect().height : 0;
      const available = Math.max(320, controlsHeight + 200, viewportHeight - Math.max(0, bounds.top));
      const height = Math.ceil(available) + 'px';
      if (node.style.getPropertyValue('--workbench-height') !== height) node.style.setProperty('--workbench-height', height);
    });
  };
  const observer = new ResizeObserver(measure);
  observer.observe(node);
  window.addEventListener('resize', measure);
  window.visualViewport?.addEventListener('resize', measure);
  document.addEventListener('fullscreenchange', measure);
  window.addEventListener('schubert:studio:fullscreen', measure);
  measure();
  return {
    update(next: boolean) { enabled = next; measure(); },
    destroy() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener('resize', measure);
      window.visualViewport?.removeEventListener('resize', measure);
      document.removeEventListener('fullscreenchange', measure);
      window.removeEventListener('schubert:studio:fullscreen', measure);
    }
  };
}

/** A native top-layer popover remains inside the Studio and its fullscreen boundary. */
export function workbenchPopover(node: HTMLElement, anchorId: string) {
  let frame = 0;
  const place = () => {
    const anchor = document.getElementById(anchorId);
    if (!anchor || !node.matches(':popover-open')) return;
    const bounds = anchor.getBoundingClientRect();
    // A menu with several groups may ask for more room; a phone shows it in one column.
    const width = Math.min(window.innerWidth <= 760 ? 366 : Number(node.dataset.popoverWidth) || 340, window.innerWidth - 24);
    const gap = 8;
    const roomBelow = window.innerHeight - bounds.bottom - gap - 12;
    const roomAbove = bounds.top - gap - 12;
    const below = roomBelow >= 250 && bounds.top < window.innerHeight / 2 || roomBelow >= roomAbove;
    node.style.width = `${width}px`;
    node.style.maxHeight = `${Math.max(120, below ? roomBelow : roomAbove)}px`;
    node.style.left = `${Math.max(12, Math.min(bounds.left, window.innerWidth - width - 12))}px`;
    node.style.top = below ? `${bounds.bottom + gap}px` : 'auto';
    node.style.bottom = below ? 'auto' : `${window.innerHeight - bounds.top + gap}px`;
  };
  const schedule = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(place); };
  const listen = (open: boolean) => {
    window[open ? 'addEventListener' : 'removeEventListener']('resize', schedule);
    document[open ? 'addEventListener' : 'removeEventListener']('scroll', schedule, true);
  };
  const toggle = (event: Event) => {
    if ((event as ToggleEvent).newState === 'open') {
      place();
      listen(true);
      // A menu that only holds text takes the focus itself, so the arrow keys scroll it straight away.
      (node.querySelector<HTMLElement>('button:not(:disabled),input:not(:disabled),a[href]') ?? (node.tabIndex === 0 ? node : null))?.focus({ preventScroll: true });
    } else {
      listen(false);
      if (node.contains(document.activeElement)) document.getElementById(anchorId)?.focus({ preventScroll: true });
    }
  };
  node.addEventListener('toggle', toggle);
  return { destroy() { cancelAnimationFrame(frame); listen(false); node.removeEventListener('toggle', toggle); } };
}
