// The compact Inbox context is a modal; restore only the inert values we changed.
export function activateInboxContextModal({ panel, document, media, close }) {
  const previous = [];
  for (let node = panel; node?.parentElement; node = node.parentElement) {
    for (const sibling of node.parentElement.children) {
      if (sibling !== node) {
        previous.push([sibling, sibling.inert]);
        sibling.inert = true;
      }
    }
    if (node.parentElement === document.body) break;
  }

  const onKeyDown = (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      close(true);
      return;
    }
    if (event.key !== 'Tab') return;
    const focusable = [...panel.querySelectorAll('a[href], button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled), [tabindex]:not([tabindex="-1"])')]
      .filter((element) => element.getClientRects().length > 0);
    const first = focusable[0] || panel;
    const last = focusable.at(-1) || panel;
    if (event.shiftKey && (document.activeElement === first || !panel.contains(document.activeElement) || document.activeElement === panel)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (document.activeElement === last || !panel.contains(document.activeElement) || !focusable.length)) {
      event.preventDefault();
      first.focus();
    }
  };
  const onMediaChange = () => { if (!media.matches) close(false); };
  document.addEventListener('keydown', onKeyDown, true);
  media.addEventListener('change', onMediaChange);
  panel.focus();
  return () => {
    document.removeEventListener('keydown', onKeyDown, true);
    media.removeEventListener('change', onMediaChange);
    for (const [element, inert] of previous) element.inert = inert;
  };
}

// A desktop panel can hold focus when the compact breakpoint hides it.
export function watchInboxContextBreakpoint({ media, document, panel, focusCompact }) {
  const onChange = () => {
    if (media.matches && panel()?.contains(document.activeElement)) focusCompact();
  };
  media.addEventListener('change', onChange);
  return () => media.removeEventListener('change', onChange);
}
