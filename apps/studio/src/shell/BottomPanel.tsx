/** The bottom panel: Problems (the open map's checks), Output (every notification) and History (undo steps). */
import { useEffect, useRef, useState } from 'react';
import { api } from '../engine/game/api.ts';
import { type BottomTab, setLayout, useLayout } from '../platform/layout.ts';
import { useApp } from '../state/app.ts';
import { useEditor } from '../state/editor.ts';
import { Icon } from '../ui/icons.tsx';
import { useChecks } from '../workspace/checks.ts';
import { mapInFront } from '../workspace/documents.ts';

function Problems() {
  const { issues } = useChecks();
  const hasMap = useEditor((s) => !!s.project);
  const focusOn = useEditor((s) => s.focusOn);
  const go = useApp((s) => s.go);
  if (!hasMap) return <div className="empty">Open a map to see its problems.</div>;
  if (!issues.length) return <div className="empty ok"><Icon name="check" size={14} /> No problems. The map is playable.</div>;
  return (
    <div className="rows">
      {issues.map((issue, i) => (
        <div
          key={i}
          className={`row-item issue ${issue.level}`}
          role={issue.at ? 'button' : undefined}
          title={issue.at ? 'Show on the map' : undefined}
          onClick={() => {
            if (!issue.at) return;
            if (!mapInFront()) go('build');
            focusOn(issue.at.group, issue.at.layer, issue.at.x, issue.at.y);
          }}
        >
          <Icon name={issue.level === 'info' ? 'info' : 'warn'} size={14} />
          <span className="grow">{issue.message}</span>
          {issue.at && (
            <span className="faint mono">
              area {issue.at.group + 1} · layer {issue.at.layer + 1} · {issue.at.x},{issue.at.y}
            </span>
          )}
        </div>
      ))}
    </div>
  );
}

function Output() {
  const log = useApp((s) => s.log);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => end.current?.scrollIntoView({ block: 'end' }), [log.length]);
  if (!log.length) return <div className="empty">Messages from saving, building and playing appear here.</div>;
  return (
    <div className="rows mono">
      {log.map((l, i) => (
        <div key={i} className={`row-item log ${l.kind}`}>
          <span className="faint">{new Date(l.time).toLocaleTimeString()}</span>
          <span className="grow">{l.text}</span>
        </div>
      ))}
      <div ref={end} />
    </div>
  );
}

function History() {
  const undo = useEditor((s) => s.undoLabels);
  const redo = useEditor((s) => s.redoLabels);
  const hasMap = useEditor((s) => !!s.project);
  if (!hasMap) return <div className="empty">Open a map to see its history.</div>;
  const step = (n: number) => {
    const e = useEditor.getState();
    for (let i = 0; i < Math.abs(n); i++) (n < 0 ? e.undo : e.redo)();
  };
  return (
    <div className="rows">
      <div className={`row-item history ${undo.length === 0 ? 'current' : ''}`} onClick={() => step(-undo.length)}>
        <Icon name="folder" size={13} />
        <span className="grow">Opened</span>
      </div>
      {undo.map((l, i) => (
        <div key={`u${i}`} className={`row-item history ${i === undo.length - 1 ? 'current' : ''}`} onClick={() => step(i + 1 - undo.length)}>
          <Icon name="check" size={13} />
          <span className="grow">{l.text}</span>
          <span className="faint">{new Date(l.time).toLocaleTimeString()}</span>
        </div>
      ))}
      {[...redo].reverse().map((l, i) => (
        <div key={`r${i}`} className="row-item history undone" onClick={() => step(i + 1)}>
          <Icon name="redo" size={13} />
          <span className="grow">{l.text}</span>
          <span className="faint">{new Date(l.time).toLocaleTimeString()}</span>
        </div>
      ))}
    </div>
  );
}

/** The runtime's log from the last game run (game/logs/mh-runtime.log), last lines first to read. */
function GameLog() {
  const [text, setText] = useState<string | null>(null);
  const [filter, setFilter] = useState('');
  const load = () => void api.log().then(setText, (e) => setText(`Could not read the log: ${(e as Error).message}`));
  useEffect(load, []);
  const lines = (text ?? '').split(/\r?\n/).filter((l) => l && (!filter || l.toLowerCase().includes(filter.toLowerCase())));
  return (
    <div className="gamelog">
      <div className="row" style={{ padding: '4px 16px', gap: 8 }}>
        <input placeholder="Filter" value={filter} onChange={(e) => setFilter(e.target.value)} />
        <button className="small" onClick={load}>
          Reload
        </button>
        <span className="faint">{lines.length} lines</span>
      </div>
      {text === null ? (
        <div className="empty">Loading…</div>
      ) : !lines.length ? (
        <div className="empty">The log is empty. Run the game to fill it.</div>
      ) : (
        <div className="rows mono">
          {lines.slice(-2000).map((l, i) => (
            <div key={i} className={`row-item log ${/fail|error/i.test(l) ? 'error' : ''}`}>
              {l}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

const TABS: { id: BottomTab; label: string }[] = [
  { id: 'problems', label: 'Problems' },
  { id: 'output', label: 'Output' },
  { id: 'history', label: 'History' },
  { id: 'gamelog', label: 'Game Log' },
];

export function BottomPanel() {
  const { bottomTab, bottomHeight } = useLayout();
  const { issues } = useChecks();
  const errors = issues.filter((i) => i.level === 'error').length;
  const warnings = issues.filter((i) => i.level === 'warning').length;

  const startResize = (e: React.PointerEvent) => {
    const startY = e.clientY;
    const start = bottomHeight;
    const move = (m: PointerEvent) => setLayout({ bottomHeight: Math.max(90, Math.min(window.innerHeight * 0.7, start + startY - m.clientY)) });
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  return (
    <div className="bottom-panel" style={{ height: bottomHeight }}>
      <div className="resize-handle horizontal" onPointerDown={startResize} />
      <div className="panel-tabs">
        {TABS.map((t) => (
          <button key={t.id} className={bottomTab === t.id ? 'active' : ''} onClick={() => setLayout({ bottomTab: t.id })}>
            {t.label}
            {t.id === 'problems' && (errors || warnings) ? <span className={`count ${errors ? 'bad' : 'warn'}`}>{errors + warnings}</span> : null}
          </button>
        ))}
        <div className="grow" />
        <button className="icon ghost" title="Hide the panel (Ctrl+J)" onClick={() => setLayout({ bottomOpen: false })}>
          <Icon name="close" size={14} />
        </button>
      </div>
      <div className="panel-body scroll">
        {bottomTab === 'problems' && <Problems />}
        {bottomTab === 'output' && <Output />}
        {bottomTab === 'history' && <History />}
        {bottomTab === 'gamelog' && <GameLog />}
      </div>
    </div>
  );
}
