/**
 * Outline: everything in the map as one tree. Areas › layers › entities, then
 * the map's events and paths. Click to select and jump; type to filter.
 */
import { useMemo, useState } from 'react';
import { typeName } from '../../engine/game/looks.ts';
import { useGame } from '../../state/app.ts';
import { useEditor } from '../../state/editor.ts';
import { Icon } from '../../ui/icons.tsx';

export function Outline() {
  const game = useGame();
  const project = useEditor((s) => s.project);
  useEditor((s) => s.revision);
  const group = useEditor((s) => s.group);
  const layer = useEditor((s) => s.layer);
  const selection = useEditor((s) => s.selection);
  const eventId = useEditor((s) => s.event);
  const [filter, setFilter] = useState('');
  const [closed, setClosed] = useState<Set<string>>(new Set());
  const f = filter.toLowerCase();
  const match = (text: string) => !f || text.toLowerCase().includes(f);

  const toggle = (key: string) =>
    setClosed((c) => {
      const n = new Set(c);
      if (n.has(key)) n.delete(key);
      else n.add(key);
      return n;
    });

  const ed = useEditor.getState;
  const goEntity = (g: number, l: number, id: number, x: number, y: number) => {
    ed().focusOn(g, l, Math.floor(x / 256), Math.floor(y / 256));
    ed().select({ kind: 'entity', group: g, layer: l, id });
  };

  const rows = useMemo(() => {
    if (!project) return null;
    return project.groups.map((g, gi) => ({
      g,
      gi,
      layers: g.layers.map((l, li) => ({ l, li, entities: l.entities.map((e) => ({ e, name: typeName(game, project, e.type) })).filter((x) => match(x.name) || match(String(x.e.id))) })),
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project, game, f, useEditor.getState().revision]);

  if (!project || !rows) return null;
  const events = project.events.filter((e) => match(e.name));
  const paths = project.paths.filter((p) => p.group >= 0 && match(`path ${p.id}`));

  return (
    <div className="outline">
      <input className="outline-filter" placeholder="Filter" value={filter} onChange={(e) => setFilter(e.target.value)} />
      <div className="outline-tree scroll">
        {rows.map(({ g, gi, layers }) => {
          const gk = `g${gi}`;
          return (
            <div key={gk}>
              <div className={`tree-row depth0 ${gi === group ? 'current' : ''}`} onClick={() => toggle(gk)}>
                <span className="twist">{closed.has(gk) ? '▸' : '▾'}</span>
                {g.name}
                {gi === project.initialGroup && <span className="faint"> (start)</span>}
              </div>
              {!closed.has(gk) &&
                layers.map(({ l, li, entities }) => {
                  const lk = `${gk}l${li}`;
                  return (
                    <div key={lk}>
                      <div className={`tree-row depth1 ${gi === group && li === layer ? 'current' : ''}`} onClick={() => ed().setActive(gi, li)} onDoubleClick={() => toggle(lk)}>
                        <span
                          className="twist"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggle(lk);
                          }}
                        >
                          {closed.has(lk) ? '▸' : '▾'}
                        </span>
                        {l.name}
                        <span className="faint right">
                          {l.width}×{l.height} · {l.entities.length}
                        </span>
                      </div>
                      {!closed.has(lk) &&
                        entities.map(({ e, name }) => {
                          const sel = selection?.kind === 'entity' && selection.id === e.id && selection.group === gi && selection.layer === li;
                          return (
                            <div key={e.id} className={`tree-row depth2 ${sel ? 'selected' : ''} ${e.disabled ? 'dim' : ''}`} onClick={() => goEntity(gi, li, e.id, e.x, e.y)}>
                              <Icon name="entity" size={12} />
                              {name}
                              <span className="faint right mono">
                                {Math.floor(e.x / 256)},{Math.floor(e.y / 256)}
                              </span>
                            </div>
                          );
                        })}
                    </div>
                  );
                })}
            </div>
          );
        })}
        <div className="tree-row depth0" onClick={() => toggle('events')}>
          <span className="twist">{closed.has('events') ? '▸' : '▾'}</span>Events <span className="faint">&nbsp;{project.events.length}</span>
        </div>
        {!closed.has('events') &&
          events.map((e) => (
            <div
              key={e.id}
              className={`tree-row depth1 ${eventId === e.id ? 'selected' : ''} ${e.enabled ? '' : 'dim'}`}
              onClick={() => {
                ed().setTool('events');
                ed().setEvent(e.id);
              }}
            >
              <Icon name="bolt" size={12} />
              {e.name || `Event ${e.id}`}
            </div>
          ))}
        <div className="tree-row depth0" onClick={() => toggle('paths')}>
          <span className="twist">{closed.has('paths') ? '▸' : '▾'}</span>Paths <span className="faint">&nbsp;{paths.length}</span>
        </div>
        {!closed.has('paths') &&
          paths.map((p) => (
            <div
              key={p.id}
              className="tree-row depth1"
              onClick={() => {
                const first = p.points[0];
                if (first) ed().focusOn(p.group, p.layer, Math.floor(first.x / 256), Math.floor(first.y / 256));
                ed().setTool('path');
                ed().setSelectedPath(p.id);
              }}
            >
              <Icon name="path" size={12} />
              Path {p.id}
              <span className="faint right">
                {p.points.length} points · area {p.group + 1} layer {p.layer + 1}
              </span>
            </div>
          ))}
      </div>
    </div>
  );
}
