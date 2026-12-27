/**
 * Ctrl+K: every command, every open tab and every recent map in one searchable
 * list. Typing filters by fuzzy match on title and category.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { openMapFile } from '../actions.ts';
import { type RecentFile, api } from '../engine/game/api.ts';
import { type Command, formatKeys, isEnabled, recentCommands, runCommand, useCommands } from '../platform/commands.ts';
import { closeDialog } from '../platform/dialogs.ts';
import { DOC_ICONS, useApp } from '../state/app.ts';
import { Icon } from '../ui/icons.tsx';
import { activate, tabTitle } from '../workspace/documents.ts';

interface Item {
  key: string;
  title: string;
  hint: string;
  icon?: string;
  keys?: string;
  disabled?: boolean;
  run: () => void;
}

/** Fuzzy score: every query character in order; contiguous runs and word starts score higher. -1 = no match. */
export function fuzzy(query: string, text: string): number {
  if (!query) return 0;
  const q = query.toLowerCase();
  const t = text.toLowerCase();
  let score = 0;
  let ti = 0;
  let run = 0;
  for (const ch of q) {
    const found = t.indexOf(ch, ti);
    if (found < 0) return -1;
    run = found === ti ? run + 1 : 0;
    score += 1 + run * 2 + (found === 0 || /[\s.:-]/.test(t[found - 1]) ? 3 : 0);
    ti = found + 1;
  }
  return score - t.length * 0.01;
}

export function CommandPalette() {
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const [recentMaps, setRecentMaps] = useState<RecentFile[]>([]);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const commands = useCommands((s) => s.commands);
  const tabs = useApp((s) => s.tabs);

  useEffect(() => {
    input.current?.focus();
    void api.recent().then(setRecentMaps, () => {});
  }, []);

  const items = useMemo(() => {
    const fromCommand = (c: Command): Item => ({
      key: c.id,
      title: `${c.category}: ${c.title}`,
      hint: c.detail ?? '',
      icon: c.icon,
      keys: c.keys?.split(',')[0],
      disabled: !isEnabled(c),
      run: () => runCommand(c.id),
    });
    const all: Item[] = [];
    const recent = recentCommands();
    for (const id of recent) {
      const c = commands.get(id);
      if (c && !c.hidden) all.push({ ...fromCommand(c), key: `recent:${id}`, hint: 'recently used' });
    }
    for (const c of commands.values()) if (!c.hidden) all.push(fromCommand(c));
    for (const t of tabs) all.push({ key: `tab:${t.id}`, title: `Tab: ${tabTitle(t.id, t.kind)}`, hint: 'open', icon: DOC_ICONS[t.kind], run: () => activate(t.id) });
    for (const r of recentMaps.filter((m) => !m.missing)) all.push({ key: `file:${r.path}`, title: `Open: ${r.name.replace(/\.mhproject$/i, '')}`, hint: r.path, icon: 'folder', run: () => void openMapFile(r.path) });
    if (!query) return all.filter((i, n) => !i.key.startsWith('file:') || n < 400);
    return all
      .filter((i) => !i.key.startsWith('recent:'))
      .map((i) => ({ i, s: fuzzy(query, i.title) }))
      .filter((x) => x.s >= 0)
      .sort((a, b) => b.s - a.s || Number(a.i.disabled) - Number(b.i.disabled))
      .map((x) => x.i);
  }, [commands, tabs, recentMaps, query]);

  useEffect(() => setIndex(0), [query]);
  useEffect(() => {
    list.current?.querySelector('.active')?.scrollIntoView({ block: 'nearest' });
  }, [index]);

  const choose = (item: Item | undefined) => {
    if (!item || item.disabled) return;
    closeDialog();
    item.run();
  };

  return (
    <div className="backdrop palette-backdrop" onPointerDown={(e) => e.target === e.currentTarget && closeDialog()}>
      <div className="palette" role="dialog" aria-label="Command palette">
        <div className="palette-input">
          <Icon name="search" size={16} />
          <input
            ref={input}
            value={query}
            placeholder="Type a command, a tab or a map name"
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') setIndex((i) => Math.min(items.length - 1, i + 1));
              else if (e.key === 'ArrowUp') setIndex((i) => Math.max(0, i - 1));
              else if (e.key === 'Enter') choose(items[index]);
              else if (e.key === 'Escape') closeDialog();
              else return;
              e.preventDefault();
            }}
          />
        </div>
        <div className="palette-list scroll" ref={list}>
          {items.slice(0, 200).map((item, i) => (
            <div key={item.key} className={`palette-item ${i === index ? 'active' : ''} ${item.disabled ? 'disabled' : ''}`} onPointerMove={() => setIndex(i)} onClick={() => choose(item)}>
              <span className="icon">{item.icon && <Icon name={item.icon} size={15} />}</span>
              <span className="title">{item.title}</span>
              <span className="hint">{item.hint}</span>
              {item.keys && <kbd>{formatKeys(item.keys)}</kbd>}
            </div>
          ))}
          {!items.length && <div className="empty">Nothing matches "{query}".</div>}
        </div>
      </div>
    </div>
  );
}
