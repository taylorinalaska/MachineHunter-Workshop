/** The status bar: game status on the left, the map's cursor and budgets in the middle, problems and save state on the right. */
import { MAX_DEFINITIONS, MAX_MAP_BYTES, MAX_TILES } from '@mh/core';
import { toggleBottom } from '../platform/layout.ts';
import { useApp } from '../state/app.ts';
import { useEditor } from '../state/editor.ts';
import { Icon } from '../ui/icons.tsx';
import { useChecks } from '../workspace/checks.ts';
import { mapInFront } from '../workspace/documents.ts';

function Meter({ label, value, max, format }: { label: string; value: number; max: number; format?: (n: number) => string }) {
  const ratio = Math.min(1, value / max);
  const show = format ?? String;
  return (
    <span className="meter" title={`${label}: ${show(value)} of ${show(max)}`}>
      {label}
      <span className="bar">
        <i className={ratio > 0.92 ? 'bad' : ratio > 0.75 ? 'warn' : ''} style={{ width: `${ratio * 100}%` }} />
      </span>
    </span>
  );
}

function MapStatus() {
  const hover = useEditor((s) => s.hover);
  const project = useEditor((s) => s.project)!;
  const group = useEditor((s) => s.group);
  const layer = useEditor((s) => s.layer);
  const tool = useEditor((s) => s.tool);
  const { stats } = useChecks();
  const active = project.groups[group]?.layers[layer];
  if (!active) return null;
  return (
    <>
      <span className="seg mono">{hover ? `${hover.x}, ${hover.y}` : '–, –'}</span>
      <span className="seg">
        {project.groups[group].name} › {active.name} <span className="faint">{active.width}×{active.height}</span>
      </span>
      <span className="seg faint">{tool}</span>
      <span className="grow" />
      {stats && (
        <>
          <Meter label="Shapes" value={stats.definitions} max={MAX_DEFINITIONS} />
          <Meter label="Tiles" value={stats.tiles} max={MAX_TILES} />
          <Meter label="Size" value={stats.mapBytes} max={MAX_MAP_BYTES} format={(n) => `${Math.round(n / 1024)} KB`} />
        </>
      )}
    </>
  );
}

export function StatusBar() {
  const status = useApp((s) => s.status);
  useApp((s) => s.active);
  const hasMap = useEditor((s) => !!s.project) && mapInFront();
  const dirty = useEditor((s) => s.dirty);
  const autosavedAt = useEditor((s) => s.autosavedAt);
  const { issues } = useChecks();
  const errors = issues.filter((i) => i.level === 'error').length;
  const warnings = issues.filter((i) => i.level === 'warning').length;
  return (
    <div className="statusbar">
      <span className={`seg game ${status?.game.runtime ? 'ok' : 'warn'}`} title={status?.root}>
        <i className="dot" /> {status?.game.runtime ? 'Game ready' : 'Runtime not built'}
      </span>
      {hasMap ? <MapStatus /> : <span className="grow" />}
      {hasMap && (
        <>
          <button className="seg link" onClick={() => toggleBottom('problems')} title="Problems (Ctrl+Shift+U)">
            <Icon name="warn" size={12} /> {errors} <Icon name="info" size={12} /> {warnings}
          </button>
          <span className="seg faint">{dirty ? (autosavedAt ? `Unsaved · autosaved ${new Date(autosavedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'Unsaved') : 'Saved'}</span>
        </>
      )}
    </div>
  );
}
