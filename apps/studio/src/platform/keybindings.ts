/**
 * The one keyboard listener. It turns a key press into the `keys` string a
 * command declares (`Ctrl+Shift+S`, `F5`, `B`) and runs the first enabled
 * command bound to it.
 *
 * Rules, the same everywhere:
 * - While typing in a field, only shortcuts with Ctrl (or F-keys) fire, and
 *   Ctrl+Z/Y/A/C/V/X stay with the field.
 * - While a dialog is open, nothing behind it fires except Escape handling of the dialog itself.
 */
import { getCommand, isEnabled, runCommand, useCommands } from './commands.ts';

const TEXT_KEYS = new Set(['ctrl+z', 'ctrl+y', 'ctrl+shift+z', 'ctrl+a', 'ctrl+c', 'ctrl+v', 'ctrl+x']);

/** A dialog or overlay is open: shortcuts for what is behind it must not fire. */
export const modalOpen = (): boolean => !!document.querySelector('.backdrop');

export function eventKeys(e: KeyboardEvent): string {
  const parts: string[] = [];
  if (e.ctrlKey || e.metaKey) parts.push('Ctrl');
  if (e.shiftKey) parts.push('Shift');
  if (e.altKey) parts.push('Alt');
  let key = e.key;
  if (key === ' ') key = 'Space';
  else if (key.length === 1) key = key.toUpperCase();
  else if (key === 'Esc') key = 'Escape';
  else if (key === 'Del') key = 'Delete';
  if (['Control', 'Shift', 'Alt', 'Meta'].includes(key)) return parts.join('+');
  // Shift+letter arrives as an upper-case letter already; keep "Shift+" so bindings can tell.
  parts.push(key);
  return parts.join('+');
}

const norm = (keys: string) => keys.toLowerCase().replace(/\s+/g, '');

function typing(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  return el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable;
}

/** Commands bound to a key combination, most recently registered last. */
export function commandsForKeys(keys: string) {
  const wanted = norm(keys);
  return [...useCommands.getState().commands.values()].filter((c) => c.keys && c.keys.split(',').some((k) => norm(k) === wanted));
}

export function installKeybindings(): () => void {
  const onKey = (e: KeyboardEvent) => {
    if (e.defaultPrevented) return;
    const keys = eventKeys(e);
    if (!keys) return;
    const n = norm(keys);
    const hasCtrl = e.ctrlKey || e.metaKey;
    const isF = /^f\d+$/.test(n.split('+').pop() ?? '');
    if (modalOpen() && n !== 'ctrl+shift+p' && n !== 'ctrl+k') return;
    if (typing(e.target)) {
      if (!hasCtrl && !isF) return;
      if (TEXT_KEYS.has(n)) return;
    }
    const candidates = commandsForKeys(keys).filter(isEnabled);
    // Later registrations (the active document) win over earlier (global) ones.
    const command = candidates[candidates.length - 1];
    if (!command) return;
    e.preventDefault();
    runCommand(command.id);
  };
  window.addEventListener('keydown', onKey);
  return () => window.removeEventListener('keydown', onKey);
}

export const shortcutOf = (id: string): string | undefined => getCommand(id)?.keys?.split(',')[0];
