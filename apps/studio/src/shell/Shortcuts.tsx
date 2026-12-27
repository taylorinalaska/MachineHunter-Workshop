/** Every keyboard shortcut, generated from the command registry, grouped by category. */
import { useState } from 'react';
import { type CommandCategory, formatKeys, useCommands } from '../platform/commands.ts';
import { closeDialog } from '../platform/dialogs.ts';
import { Dialog } from '../ui/common.tsx';

const ORDER: CommandCategory[] = ['File', 'Edit', 'View', 'Tool', 'Map', 'Play', 'Go', 'Help'];

export function ShortcutList({ compact = false, filter = '' }: { compact?: boolean; filter?: string }) {
  const commands = useCommands((s) => s.commands);
  const f = filter.toLowerCase();
  const bound = [...commands.values()].filter((c) => c.keys && (!f || c.title.toLowerCase().includes(f) || c.keys.toLowerCase().includes(f)));
  return (
    <div className={`shortcut-list ${compact ? 'compact' : ''}`}>
      {ORDER.map((cat) => {
        const list = bound.filter((c) => c.category === cat);
        if (!list.length) return null;
        return (
          <div key={cat} className="shortcut-group">
            {!compact && <h4>{cat}</h4>}
            {list.map((c) => (
              <div key={c.id} className="help-key">
                <span className="keys">
                  {c.keys!.split(',').map((k) => (
                    <span key={k} className="kbd">
                      {formatKeys(k)}
                    </span>
                  ))}
                </span>
                <span>{c.title}</span>
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
}

export function ShortcutsDialog() {
  const [filter, setFilter] = useState('');
  return (
    <Dialog title="Keyboard Shortcuts" width={720} onClose={closeDialog}>
      <input className="search" autoFocus placeholder="Filter" value={filter} onChange={(e) => setFilter(e.target.value)} style={{ width: '100%', marginBottom: 12 }} />
      <ShortcutList filter={filter} />
    </Dialog>
  );
}
