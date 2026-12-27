/** The menu bar. Each item is a command id; titles, shortcuts and enabled state come from the registry. */
import { useEffect, useRef, useState } from 'react';
import { formatKeys, isEnabled, runCommand, useCommands } from '../platform/commands.ts';
import { useApp } from '../state/app.ts';
import { Icon } from '../ui/icons.tsx';
import { TOOLS } from '../features/map/commands.ts';

type Entry = string | '-';

const MENUS: { title: string; items: Entry[] }[] = [
  { title: 'File', items: ['map.new', 'map.open', 'map.openLevel', '-', 'map.save', 'map.saveAs', 'map.export', '-', 'tab.close'] },
  { title: 'Edit', items: ['edit.undo', 'edit.redo', '-', 'edit.cut', 'edit.copy', 'edit.paste', 'edit.selectAll', '-', 'edit.delete', 'edit.deleteRegion', '-', 'app.palette'] },
  {
    title: 'View',
    items: ['view.library', 'view.outline', 'view.inspector', 'view.panel', 'view.focus', '-', 'view.problems', 'view.output', 'view.history', 'view.gamelog', '-', 'view.toggle.lighting', 'view.toggle.grid', 'view.toggle.entities', 'view.toggle.labels', 'view.toggle.effects', 'view.toggle.markers', 'view.toggle.hideUpper', '-', 'view.rotate', 'view.frame'],
  },
  { title: 'Map', items: ['map.briefing', '-', 'map.layerUp', 'map.layerDown', '-', ...TOOLS.map((t) => `tool.${t.id}`)] },
  { title: 'Go', items: ['go.start', 'go.map', '-', 'go.entities', 'go.assets', 'go.mods', 'go.campaigns', 'go.settings', '-', 'tab.next', 'tab.previous'] },
  { title: 'Play', items: ['play.map', 'play.here', 'play.game'] },
  { title: 'Help', items: ['app.help', 'app.shortcuts', 'app.palette', '-', 'app.about'] },
];

function Menu({ items, close }: { items: Entry[]; close: () => void }) {
  const commands = useCommands((s) => s.commands);
  useCommands((s) => s.version);
  return (
    <div className="menu-popup" role="menu">
      {items.map((id, i) => {
        if (id === '-') return <div key={i} className="menu-sep" />;
        const c = commands.get(id);
        if (!c) return null;
        const enabled = isEnabled(c);
        const checked = c.checked?.();
        return (
          <button
            key={id}
            role="menuitem"
            className="menu-item"
            disabled={!enabled}
            onClick={() => {
              close();
              runCommand(id);
            }}
          >
            <span className="check">{checked ? <Icon name="check" size={13} /> : c.icon ? <Icon name={c.icon} size={14} /> : null}</span>
            <span className="label">{c.title}</span>
            <span className="keys">{formatKeys(c.keys?.split(',')[0])}</span>
          </button>
        );
      })}
    </div>
  );
}

export function MenuBar() {
  const [open, setOpen] = useState<number | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const status = useApp((s) => s.status);

  useEffect(() => {
    if (open === null) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(null);
      if (e.key === 'ArrowRight') setOpen((o) => (o === null ? o : (o + 1) % MENUS.length));
      if (e.key === 'ArrowLeft') setOpen((o) => (o === null ? o : (o - 1 + MENUS.length) % MENUS.length));
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [open]);

  return (
    <div className="menubar" ref={ref}>
      <div className="brand" title="Machine Hunter Studio">
        <span className="mark">MH</span>
        <span>Studio</span>
      </div>
      {MENUS.map((m, i) => (
        <div key={m.title} className="menu">
          <button className={`menu-title ${open === i ? 'open' : ''}`} onClick={() => setOpen(open === i ? null : i)} onPointerEnter={() => open !== null && setOpen(i)}>
            {m.title}
          </button>
          {open === i && <Menu items={m.items} close={() => setOpen(null)} />}
        </div>
      ))}
      <div className="grow" />
      <button className="palette-button" onClick={() => runCommand('app.palette')} title="Show all commands (Ctrl+Shift+P)">
        <Icon name="search" size={14} />
        <span>Search commands</span>
        <kbd>Ctrl+K</kbd>
      </button>
      <div className="grow" />
      <PlayButton disabled={!status?.game.runtime} />
    </div>
  );
}

function PlayButton({ disabled }: { disabled: boolean }) {
  useCommands((s) => s.version);
  const map = useCommands.getState().commands.get('play.map');
  const canMap = isEnabled(map);
  return (
    <button
      className="primary play"
      disabled={disabled}
      onClick={() => runCommand(canMap ? 'play.map' : 'play.game')}
      title={disabled ? 'The mod runtime is not built in the game folder' : canMap ? 'Play this map (F5)' : 'Run the game (Ctrl+F5)'}
    >
      <Icon name="play" size={14} /> {canMap ? 'Play Map' : 'Run Game'}
    </button>
  );
}
