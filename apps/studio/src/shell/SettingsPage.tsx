/** Settings: general preferences and the keyboard. Every command can be rebound. */
import { useEffect, useState } from 'react';
import { type Command, type CommandCategory, formatKeys, isCustomBinding, setBinding, useCommands } from '../platform/commands.ts';
import { commandsForKeys, eventKeys } from '../platform/keybindings.ts';
import { setLayout } from '../platform/layout.ts';
import { setSettings, useSettings } from '../platform/settings.ts';
import { useApp } from '../state/app.ts';

const ORDER: CommandCategory[] = ['File', 'Edit', 'View', 'Tool', 'Map', 'Play', 'Go', 'Help'];

function Recorder({ command, onDone }: { command: Command; onDone: () => void }) {
  const [keys, setKeys] = useState('');
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Escape' && !e.ctrlKey && !e.shiftKey && !e.altKey) return onDone();
      const k = eventKeys(e);
      if (!k || ['Ctrl', 'Shift', 'Alt', 'Ctrl+Shift', 'Ctrl+Alt', 'Shift+Alt', 'Ctrl+Shift+Alt'].includes(k)) return;
      setKeys(k);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onDone]);
  const clash = keys ? commandsForKeys(keys).filter((c) => c.id !== command.id) : [];
  return (
    <span className="recorder">
      <span className="kbd">{keys ? formatKeys(keys) : 'Press keys…'}</span>
      {clash.length > 0 && <span className="warn-text">also {clash.map((c) => c.title).join(', ')}</span>}
      <button
        className="small"
        disabled={!keys}
        onClick={() => {
          setBinding(command.id, keys);
          onDone();
        }}
      >
        Set
      </button>
      <button className="small ghost" onClick={onDone}>
        Cancel
      </button>
    </span>
  );
}

function Keyboard() {
  const commands = useCommands((s) => s.commands);
  const [filter, setFilter] = useState('');
  const [recording, setRecording] = useState<string | null>(null);
  const f = filter.toLowerCase();
  const list = [...commands.values()].filter((c) => !f || `${c.category} ${c.title} ${c.keys ?? ''}`.toLowerCase().includes(f));
  return (
    <section className="settings-section">
      <h2>Keyboard</h2>
      <input placeholder="Filter commands or keys" value={filter} onChange={(e) => setFilter(e.target.value)} style={{ width: 360 }} />
      <table className="grid-table">
        <thead>
          <tr>
            <th>Command</th>
            <th>Shortcut</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {ORDER.flatMap((cat) =>
            list
              .filter((c) => c.category === cat)
              .map((c) => (
                <tr key={c.id}>
                  <td>
                    <span className="faint">{c.category}:</span> {c.title}
                  </td>
                  <td>
                    {recording === c.id ? (
                      <Recorder command={c} onDone={() => setRecording(null)} />
                    ) : (
                      <span className={isCustomBinding(c.id) ? 'custom' : ''}>
                        {c.keys
                          ? c.keys.split(',').map((k) => (
                              <span key={k} className="kbd">
                                {formatKeys(k)}
                              </span>
                            ))
                          : <span className="faint">–</span>}
                      </span>
                    )}
                  </td>
                  <td className="actions">
                    <button className="small ghost" onClick={() => setRecording(c.id)}>
                      Change
                    </button>
                    <button className="small ghost" disabled={!c.keys} onClick={() => setBinding(c.id, '')}>
                      Clear
                    </button>
                    <button className="small ghost" disabled={!isCustomBinding(c.id)} onClick={() => setBinding(c.id, null)}>
                      Default
                    </button>
                  </td>
                </tr>
              )),
          )}
        </tbody>
      </table>
    </section>
  );
}

export function SettingsPage() {
  const settings = useSettings();
  const status = useApp((s) => s.status);
  return (
    <div className="page settings">
      <header>
        <h1>Settings</h1>
      </header>
      <section className="settings-section">
        <h2>General</h2>
        <label className="setting">
          <span>Autosave every</span>
          <select value={settings.autosaveSeconds} onChange={(e) => setSettings({ autosaveSeconds: Number(e.target.value) })}>
            <option value={0}>Off</option>
            <option value={30}>30 seconds</option>
            <option value={60}>1 minute</option>
            <option value={180}>3 minutes</option>
            <option value={600}>10 minutes</option>
          </select>
        </label>
        <label className="setting">
          <span>Mouse hint over the map</span>
          <input type="checkbox" checked={settings.viewportHint} onChange={(e) => setSettings({ viewportHint: e.target.checked })} />
        </label>
        <div className="setting">
          <span>Window layout</span>
          <button className="small" onClick={() => setLayout({ bottomOpen: false, bottomTab: 'problems', bottomHeight: 200, libraryOpen: true, libraryTab: 'tool', inspectorOpen: true, inspectorTab: 'selection', libraryWidth: 280, inspectorWidth: 300 })}>
            Reset
          </button>
        </div>
        <div className="setting">
          <span>Game folder</span>
          <code>{status?.root}</code>
        </div>
      </section>
      <Keyboard />
    </div>
  );
}
