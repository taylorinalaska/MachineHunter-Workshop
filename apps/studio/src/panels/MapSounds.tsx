/** The map's sound set: the theme's own sounds, and game sounds the map loads besides them. */
import { useMemo, useState } from 'react';
import { levelChoices } from '../engine/map/borrow.ts';
import { playRaw } from '../engine/game/audio.ts';
import { useGame } from '../state/app.ts';
import { useEditor } from '../state/editor.ts';
import { Dialog, Field } from '../ui/common.tsx';
import { Icon } from '../ui/icons.tsx';

export function MapSoundsDialog({ onClose }: { onClose: () => void }) {
  const game = useGame();
  const project = useEditor((s) => s.project)!;
  const edit = useEditor((s) => s.edit);
  useEditor((s) => s.revision);
  const [from, setFrom] = useState<string>(project.baseLevel);
  const theme = useMemo(() => new Set(game.levelSounds(project.baseLevel)), [game, project.baseLevel]);
  const sample = (id: number) => game.sounds.find((s) => s.id === id)?.sample ?? '';
  const name = (id: number) => `${id} · ${sample(id).replace(/\.RAW$/i, '')}`;
  const play = (id: number) => {
    const s = sample(id);
    if (s && game.archive.has(s)) playRaw(game.archive.read(s));
  };
  const offered = game.levelSounds(from).filter((id) => !theme.has(id) && !project.soundSet.includes(id));

  return (
    <Dialog title="Map sounds" width={480} onClose={onClose} footer={<button onClick={onClose}>Done</button>}>
      <h3 className="section-title">Also loaded ({project.soundSet.length})</h3>
      <div className="list" style={{ maxHeight: 200, overflow: 'auto' }}>
        {project.soundSet.map((id) => (
          <div key={id} className="item">
            <span className="grow">{name(id)}</span>
            <button className="small icon ghost" title="Play" onClick={() => play(id)}>
              <Icon name="sound" size={14} />
            </button>
            <button className="small icon ghost" title="Remove" onClick={() => edit((p) => void (p.soundSet = p.soundSet.filter((x) => x !== id)))}>
              <Icon name="close" size={14} />
            </button>
          </div>
        ))}
        {!project.soundSet.length && <div className="empty">Only the theme's {theme.size} sounds</div>}
      </div>
      <h3 className="section-title" style={{ marginTop: 12 }}>
        Add
      </h3>
      <Field label="From">
        <select value={from} onChange={(e) => setFrom(e.target.value)}>
          {levelChoices(game).map((l) => (
            <option key={l.id} value={l.id}>
              {l.title}
            </option>
          ))}
        </select>
      </Field>
      <div className="list" style={{ maxHeight: 200, overflow: 'auto' }}>
        {offered.map((id) => (
          <div key={id} className="item">
            <span className="grow">{name(id)}</span>
            <button className="small icon ghost" title="Play" onClick={() => play(id)}>
              <Icon name="sound" size={14} />
            </button>
            <button className="small icon ghost" title="Add" onClick={() => edit((p) => void p.soundSet.push(id))}>
              <Icon name="plus" size={14} />
            </button>
          </div>
        ))}
        {!offered.length && <div className="empty">{from === project.baseLevel ? 'The theme loads these already.' : 'All added or loaded already.'}</div>}
      </div>
    </Dialog>
  );
}
