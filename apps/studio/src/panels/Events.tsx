/** The Events tool's panel: every event of the map, and the one open in it. */
import { EVENT_COUNTERS, type EventAction, type EventCondition, type EventWhen, KEY_COUNT, type MapEvent, type MapProject, type TriggerFaces } from '@mh/core';
import { type ReactNode, useEffect } from 'react';
import { ACTION_KINDS, CONDITION_KINDS, EVENT_PRESETS, WHEN_KINDS, actionLabel, addEvent, conditionLabel, pickKind, removeEvent, whenLabel } from '../engine/map/events.ts';
import { useGame } from '../state/app.ts';
import { type EventPick, useEditor } from '../state/editor.ts';
import { Field, NumberInput, TileCanvas } from '../ui/common.tsx';
import { Icon } from '../ui/icons.tsx';
import { Materials } from '../features/map/library/materials.tsx';
import { useChecks } from '../workspace/checks.ts';

const COUNTERS = Array.from({ length: EVENT_COUNTERS }, (_, i) => i);
const KEYS = Array.from({ length: KEY_COUNT }, (_, i) => i + 1);

/** Picks another event of the map. */
function EventSelect({ project, self, value, onChange, none }: { project: MapProject; self: number; value: number | null; onChange: (id: number | null) => void; none?: string }) {
  const others = project.events.filter((e) => e.id !== self);
  return (
    <select value={value ?? ''} onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))}>
      {none !== undefined ? <option value="">{none}</option> : !others.some((e) => e.id === value) && <option value="">Choose…</option>}
      {others.map((e) => (
        <option key={e.id} value={e.id}>
          {e.name}
        </option>
      ))}
    </select>
  );
}

/** One row of the open event, with its controls and a remove button. */
function Row({ label, children, onRemove, onUp }: { label: string; children?: ReactNode; onRemove: () => void; onUp?: () => void }) {
  return (
    <div className="event-row">
      <div className="event-row-head">
        <span className="grow">{label}</span>
        {onUp && (
          <button className="small ghost icon" title="Move up" onClick={onUp}>
            <Icon name="up" size={13} />
          </button>
        )}
        <button className="small ghost icon" title="Remove" onClick={onRemove}>
          <Icon name="close" size={13} />
        </button>
      </div>
      {children && <div className="event-row-body">{children}</div>}
    </div>
  );
}

/** The map-picking button of a row: how many cells or entities it has, active while picking. */
function PickButton({ at, text }: { at: EventPick; text: string }) {
  const pick = useEditor((s) => s.eventPick);
  const setEventPick = useEditor((s) => s.setEventPick);
  const active = pick?.list === at.list && pick.index === at.index;
  return (
    <button className={`small ${active ? 'primary' : ''}`} onClick={() => setEventPick(active ? null : at)} title={active ? 'Done (Esc)' : 'Pick on the map'}>
      <Icon name="target" size={13} /> {active ? 'Done' : text}
    </button>
  );
}

const count = (n: number, one: string, many: string) => (n ? `${n} ${n === 1 ? one : many}` : `Pick ${many}`);

export function EventsPanel() {
  const game = useGame();
  const project = useEditor((s) => s.project)!;
  const id = useEditor((s) => s.event);
  const pick = useEditor((s) => s.eventPick);
  const setEvent = useEditor((s) => s.setEvent);
  const setEventPick = useEditor((s) => s.setEventPick);
  const edit = useEditor((s) => s.edit);
  const brush = useEditor((s) => s.brush);
  const group = useEditor((s) => s.group);
  const layer = useEditor((s) => s.layer);
  useEditor((s) => s.revision);
  const { issues } = useChecks();
  const ev = project.events.find((e) => e.id === id);

  // The open event may have gone (undo, deleted): fall back to the first.
  useEffect(() => {
    if (!ev && project.events.length) setEvent(project.events[0].id);
  }, [ev, project.events.length, setEvent]);

  const create = (preset: string) => {
    let made = -1;
    edit((p) => void (made = addEvent(p, preset, { group, layer })));
    setEvent(made);
    // Start picking the first place the preset needs.
    const e = useEditor.getState().project!.events.find((x) => x.id === made);
    if (e?.when[0] && pickKind(e.when[0])) setEventPick({ list: 'when', index: 0 });
  };
  const change = (mutate: (e: MapEvent) => void) =>
    edit((p) => {
      const e = p.events.find((x) => x.id === ev?.id);
      if (e) mutate(e);
    });
  // Rows are changed through the live project, which `edit` snapshots first.
  const setWhen = (i: number, patch: Partial<EventWhen>) => change((e) => void Object.assign(e.when[i], patch));
  const setIf = (i: number, patch: Partial<EventCondition>) => change((e) => void Object.assign(e.conditions[i], patch));
  const setDo = (i: number, patch: Partial<EventAction>) => change((e) => void Object.assign(e.actions[i], patch));
  // A removed or moved row can no longer be the one being picked.
  const dropPick = () => setEventPick(null);

  const firstOther = () => project.events.find((e) => e.id !== ev?.id)?.id ?? -1;
  const add = (list: 'when' | 'if' | 'do', kind: string) => {
    if (!ev) return;
    const here = { group, layer };
    if (list === 'when') {
      const row = WHEN_KINDS.find((k) => k.kind === kind)!.make(here);
      if (row.kind === 'event') row.event = firstOther();
      change((e) => void e.when.push(row));
      if (pickKind(row)) setEventPick({ list: 'when', index: ev.when.length });
    } else if (list === 'if') {
      const row = CONDITION_KINDS.find((k) => k.kind === kind)!.make();
      if (row.kind === 'ran') row.event = firstOther();
      change((e) => void e.conditions.push(row));
    } else {
      const row = ACTION_KINDS.find((k) => k.kind === kind)!.make(here, brush.wallTile);
      if (row.kind === 'event') row.event = firstOther();
      if (row.kind === 'effect') row.effect = project.effects[0]?.id ?? -1;
      change((e) => void e.actions.push(row));
      if (pickKind(row)) setEventPick({ list: 'do', index: ev.actions.length });
    }
  };

  const mine = ev ? issues.filter((i) => i.message.startsWith(`The event "${ev.name || 'unnamed'}"`)) : [];
  const picking = pick && ev ? (pick.list === 'when' ? ev.when[pick.index] : ev.actions[pick.index]) : undefined;

  return (
    <>
      <div className="row event-picker" style={{ marginBottom: 8 }}>
        <select value={ev?.id ?? ''} onChange={(e) => setEvent(Number(e.target.value))} disabled={!project.events.length}>
          {!project.events.length && <option value="">No events</option>}
          {project.events.map((e) => (
            <option key={e.id} value={e.id}>
              {e.name}
              {e.enabled ? '' : ' (off)'}
            </option>
          ))}
        </select>
        <select className="new-event" value="" onChange={(e) => e.target.value && create(e.target.value)} title="New event">
          <option value="">+ New</option>
          {EVENT_PRESETS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </select>
      </div>
      {ev && (
        <>
          <Field label="Name">
            <input value={ev.name} maxLength={40} onChange={(e) => change((x) => void (x.name = e.target.value))} />
          </Field>
          <div className="row" style={{ margin: '2px 0 4px', gap: 14 }}>
            <label className="check" title="Off: waits for another event to turn it on">
              <input type="checkbox" checked={ev.enabled} onChange={(e) => change((x) => void (x.enabled = e.target.checked))} /> On
            </label>
            <label className="check" title="Runs every time, not only the first">
              <input type="checkbox" checked={ev.repeat} onChange={(e) => change((x) => void (x.repeat = e.target.checked))} /> Repeats
            </label>
          </div>

          <h3 className="section-title event-section">When (any)</h3>
          <div className="event-list">
            {ev.when.map((w, i) => (
              <Row
                key={i}
                label={whenLabel(w.kind)}
                onRemove={() => {
                  dropPick();
                  change((e) => void e.when.splice(i, 1));
                }}
              >
                {(w.kind === 'enter' || w.kind === 'destroyed') && <PickButton at={{ list: 'when', index: i }} text={count(w.cells.length, 'cell', 'cells')} />}
                {(w.kind === 'killed' || w.kind === 'collected') && (
                  <>
                    <PickButton at={{ list: 'when', index: i }} text={count(w.entities.length, 'entity', 'entities')} />
                    <select value={w.all ? 'all' : 'any'} onChange={(e) => setWhen(i, { all: e.target.value === 'all' })}>
                      <option value="any">Any of them</option>
                      <option value="all">All of them</option>
                    </select>
                  </>
                )}
                {w.kind === 'time' && (
                  <>
                    <NumberInput value={w.seconds} min={0} max={3600} step={0.5} onChange={(seconds) => setWhen(i, { seconds })} /> s
                  </>
                )}
                {w.kind === 'event' && <EventSelect project={project} self={ev.id} value={w.event} onChange={(event) => setWhen(i, { event: event ?? -1 })} />}
              </Row>
            ))}
            <AddSelect label="Add trigger" kinds={WHEN_KINDS} onAdd={(k) => add('when', k)} />
          </div>

          <h3 className="section-title event-section">Only if (all)</h3>
          <div className="event-list">
            {ev.conditions.map((c, i) => (
              <Row key={i} label={conditionLabel(c.kind)} onRemove={() => change((e) => void e.conditions.splice(i, 1))}>
                {c.kind === 'key' && (
                  <>
                    <select value={c.has ? 'has' : 'lacks'} onChange={(e) => setIf(i, { has: e.target.value === 'has' })}>
                      <option value="has">Has</option>
                      <option value="lacks">Lacks</option>
                    </select>
                    <select value={c.key} onChange={(e) => setIf(i, { key: Number(e.target.value) })}>
                      {KEYS.map((k) => (
                        <option key={k} value={k}>
                          Key {k}
                        </option>
                      ))}
                    </select>
                  </>
                )}
                {c.kind === 'ran' && (
                  <>
                    <select value={c.has ? 'has' : 'not'} onChange={(e) => setIf(i, { has: e.target.value === 'has' })}>
                      <option value="has">Has run</option>
                      <option value="not">Hasn't run</option>
                    </select>
                    <EventSelect project={project} self={ev.id} value={c.event} onChange={(event) => setIf(i, { event: event ?? -1 })} />
                  </>
                )}
                {c.kind === 'counter' && (
                  <>
                    <CounterSelect value={c.counter} onChange={(counter) => setIf(i, { counter })} />
                    <select value={c.op} onChange={(e) => setIf(i, { op: e.target.value as 'atLeast' })}>
                      <option value="atLeast">at least</option>
                      <option value="atMost">at most</option>
                      <option value="exactly">exactly</option>
                    </select>
                    <NumberInput value={c.value} min={-9999} max={9999} width={60} onChange={(value) => setIf(i, { value })} />
                  </>
                )}
              </Row>
            ))}
            <AddSelect label="Add condition" kinds={CONDITION_KINDS} onAdd={(k) => add('if', k)} />
          </div>

          <h3 className="section-title event-section">Do (in order)</h3>
          <div className="event-list">
            {ev.actions.map((a, i) => (
              <Row
                key={i}
                label={actionLabel(a.kind)}
                onRemove={() => {
                  dropPick();
                  change((e) => void e.actions.splice(i, 1));
                }}
                onUp={
                  i > 0
                    ? () => {
                        dropPick();
                        change((e) => void e.actions.splice(i - 1, 0, ...e.actions.splice(i, 1)));
                      }
                    : undefined
                }
              >
                {(a.kind === 'doors' || a.kind === 'break') && <PickButton at={{ list: 'do', index: i }} text={count(a.cells.length, a.kind === 'doors' ? 'door' : 'cell', a.kind === 'doors' ? 'doors' : 'cells')} />}
                {a.kind === 'retexture' && (
                  <>
                    <PickButton at={{ list: 'do', index: i }} text={count(a.cells.length, 'cell', 'cells')} />
                    <select value={a.faces} onChange={(e) => setDo(i, { faces: e.target.value as TriggerFaces })} title="Which faces">
                      <option value="walls">Walls</option>
                      <option value="floor">Floor</option>
                      <option value="all">All</option>
                    </select>
                    <button className="tile small-tile" title="Use the chosen wall texture" onClick={() => setDo(i, { tile: brush.wallTile })}>
                      <TileCanvas game={game} level={project.baseLevel} tile={project.tiles[a.tile & 0x3fff]} />
                    </button>
                  </>
                )}
                {a.kind === 'reveal' && <PickButton at={{ list: 'do', index: i }} text={count(a.entities.length, 'entity', 'entities')} />}
                {a.kind === 'effect' && (
                  <>
                    <select value={a.effect} onChange={(e) => setDo(i, { effect: Number(e.target.value) })}>
                      {!project.effects.some((f) => f.id === a.effect) && <option value={-1}>No effect</option>}
                      {project.effects.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name}
                        </option>
                      ))}
                    </select>
                    <PickButton at={{ list: 'do', index: i }} text={a.x >= 0 ? `At ${a.x >> 8}, ${a.y >> 8}` : 'Place'} />
                  </>
                )}
                {a.kind === 'sound' && (
                  <select
                    className="grow"
                    value={a.sound !== null ? `own:${a.sound}` : a.retail !== null ? `game:${a.retail}` : ''}
                    onChange={(e) => {
                      const [k, n] = e.target.value.split(':');
                      setDo(i, k === 'own' ? { sound: Number(n), retail: null } : { retail: Number(n), sound: null });
                    }}
                  >
                    {a.sound === null && a.retail === null && <option value="">Choose…</option>}
                    {project.sounds.length > 0 && (
                      <optgroup label="Your own sounds">
                        {project.sounds.map((s) => (
                          <option key={s.id} value={`own:${s.id}`}>
                            {s.name}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    <optgroup label="Game sounds">
                      {game.sounds
                        .filter((s) => s.id > 0)
                        .map((s) => (
                          <option key={s.id} value={`game:${s.id}`}>
                            {s.id} · {s.sample.replace(/\.RAW$/i, '')}
                          </option>
                        ))}
                    </optgroup>
                  </select>
                )}
                {a.kind === 'message' && (
                  <>
                    <input className="grow" value={a.text} maxLength={60} placeholder="Text" onChange={(e) => setDo(i, { text: e.target.value })} />
                    <NumberInput value={a.seconds} min={0.5} max={60} step={0.5} width={52} onChange={(seconds) => setDo(i, { seconds })} /> s
                  </>
                )}
                {a.kind === 'wait' && (
                  <>
                    <NumberInput value={a.seconds} min={0.1} max={600} step={0.1} onChange={(seconds) => setDo(i, { seconds })} /> s
                  </>
                )}
                {a.kind === 'key' && (
                  <>
                    <select value={a.give ? 'give' : 'take'} onChange={(e) => setDo(i, { give: e.target.value === 'give' })}>
                      <option value="give">Give</option>
                      <option value="take">Take</option>
                    </select>
                    <select value={a.key} onChange={(e) => setDo(i, { key: Number(e.target.value) })}>
                      {KEYS.map((k) => (
                        <option key={k} value={k}>
                          Key {k}
                        </option>
                      ))}
                    </select>
                  </>
                )}
                {a.kind === 'counter' && (
                  <>
                    <CounterSelect value={a.counter} onChange={(counter) => setDo(i, { counter })} />
                    <NumberInput value={a.add} min={-999} max={999} width={60} onChange={(n) => setDo(i, { add: n })} />
                  </>
                )}
                {a.kind === 'event' && (
                  <>
                    <select value={a.op} onChange={(e) => setDo(i, { op: e.target.value as 'run' })}>
                      <option value="run">Run</option>
                      <option value="enable">Turn on</option>
                      <option value="disable">Turn off</option>
                    </select>
                    <EventSelect project={project} self={ev.id} value={a.event} onChange={(event) => setDo(i, { event: event ?? -1 })} />
                  </>
                )}
                {a.kind === 'countdown' && (
                  <>
                    <input className="grow" value={a.label} maxLength={16} placeholder="Label" onChange={(e) => setDo(i, { label: e.target.value })} />
                    <NumberInput value={a.seconds} min={1} max={3600} width={60} onChange={(seconds) => setDo(i, { seconds })} /> s
                    <span className="dim">then</span>
                    <EventSelect project={project} self={ev.id} value={a.event} none="Player loses" onChange={(event) => setDo(i, { event })} />
                  </>
                )}
              </Row>
            ))}
            <AddSelect label="Add action" kinds={ACTION_KINDS} onAdd={(k) => add('do', k)} />
          </div>

          {picking?.kind === 'retexture' && <Materials show="wall" wallLabel="New texture" />}
          {mine.length > 0 && (
            <div className="event-issues">
              {mine.map((m, i) => (
                <div key={i} className={`issue ${m.level}`}>
                  <Icon name={m.level === 'info' ? 'info' : 'warn'} size={14} />
                  <span>{m.message.replace(`The event "${ev.name || 'unnamed'}" `, '')}</span>
                </div>
              ))}
            </div>
          )}
          <button
            className="small danger"
            style={{ marginTop: 12 }}
            onClick={() => {
              if (!window.confirm(`Delete "${ev.name}"?`)) return;
              dropPick();
              edit((p) => removeEvent(p, ev.id));
              setEvent(null);
            }}
          >
            <Icon name="trash" size={14} /> Delete event
          </button>
        </>
      )}
    </>
  );
}

function AddSelect({ label, kinds, onAdd }: { label: string; kinds: { kind: string; label: string }[]; onAdd: (kind: string) => void }) {
  return (
    <select className="event-add" value="" onChange={(e) => e.target.value && onAdd(e.target.value)}>
      <option value="">+ {label}</option>
      {kinds.map((k) => (
        <option key={k.kind} value={k.kind}>
          {k.label}
        </option>
      ))}
    </select>
  );
}

function CounterSelect({ value, onChange }: { value: number; onChange: (counter: number) => void }) {
  return (
    <select value={value} onChange={(e) => onChange(Number(e.target.value))}>
      {COUNTERS.map((c) => (
        <option key={c} value={c}>
          Counter {c + 1}
        </option>
      ))}
    </select>
  );
}
