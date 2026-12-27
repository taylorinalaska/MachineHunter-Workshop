/** Campaigns on the home screen: the installed ones, and the dialog that makes or edits one. */
import { useEffect, useState } from 'react';
import { WORKSHOP_MOD_ID, fileName } from '../actions.ts';
import { type CampaignDraft, draftFrom, installCampaign } from '../campaigns.ts';
import { type InstalledCampaign, type RecentFile, api } from '../engine/game/api.ts';
import { useApp } from '../state/app.ts';
import { Dialog, Field } from '../ui/common.tsx';
import { Icon } from '../ui/icons.tsx';

export function CampaignsCard({ ready }: { ready: boolean }) {
  const toast = useApp((s) => s.toast);
  const [list, setList] = useState<InstalledCampaign[] | null>(null);
  const [editing, setEditing] = useState<{ draft: CampaignDraft; previous: InstalledCampaign | null } | null>(null);
  const reload = () =>
    void api
      .campaigns()
      .then(setList)
      .catch(() => setList([]));
  useEffect(reload, []);

  const play = async (c: InstalledCampaign) => {
    try {
      await api.launchCampaign(c.mod, c.folder);
      toast(`Starting "${c.campaign.name}"…`, 'success');
    } catch (error) {
      toast((error as Error).message, 'error');
    }
  };
  const remove = async (c: InstalledCampaign) => {
    if (!window.confirm(`Remove "${c.campaign.name}" from the game? Your map files stay where they are.`)) return;
    await api.removeCampaign(c.mod, c.folder);
    reload();
  };

  return (
    <div className="card">
      <div className="row">
        <h3 className="grow">Campaigns</h3>
        <button className="small" onClick={() => setEditing({ draft: { name: 'My campaign', folder: null, steps: [] }, previous: null })}>
          <Icon name="plus" size={14} /> New campaign
        </button>
      </div>
      {list?.length === 0 && <div className="empty">None yet</div>}
      <div className="list">
        {list?.map((c) => {
          const maps = c.campaign.steps.filter((s) => 'map' in s).length;
          const editable = c.mod === WORKSHOP_MOD_ID;
          return (
            <div key={`${c.mod}/${c.folder}`} className="item" onClick={() => editable && setEditing({ draft: draftFrom(c.folder, c.campaign), previous: c })} title={`mods/${c.mod}/campaigns/${c.folder}`}>
              <Icon name="layers" />
              <span className="grow">
                {c.campaign.name}
                <br />
                <small className="faint">
                  {maps} map{maps === 1 ? '' : 's'}
                  {editable ? '' : ` · ${c.mod}`}
                </small>
              </span>
              <button
                className="small"
                disabled={!ready}
                onClick={(e) => {
                  e.stopPropagation();
                  void play(c);
                }}
              >
                <Icon name="play" size={14} /> Play
              </button>
              {editable && (
                <button
                  className="small icon ghost"
                  title="Remove from the game"
                  onClick={(e) => {
                    e.stopPropagation();
                    void remove(c);
                  }}
                >
                  <Icon name="trash" size={14} />
                </button>
              )}
            </div>
          );
        })}
      </div>
      {editing && (
        <CampaignDialog
          initial={editing.draft}
          previous={editing.previous}
          onClose={(changed) => {
            setEditing(null);
            if (changed) reload();
          }}
        />
      )}
    </div>
  );
}

function CampaignDialog({ initial, previous, onClose }: { initial: CampaignDraft; previous: InstalledCampaign | null; onClose: (changed: boolean) => void }) {
  const toast = useApp((s) => s.toast);
  const [draft, setDraft] = useState(initial);
  const [recent, setRecent] = useState<RecentFile[]>([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    void api
      .recent()
      .then((r) => setRecent(r.filter((x) => !x.missing)))
      .catch(() => undefined);
  }, []);

  const steps = draft.steps;
  const setSteps = (next: CampaignDraft['steps']) => setDraft({ ...draft, steps: next });
  const move = (i: number, by: number) => {
    const next = [...steps];
    next.splice(i + by, 0, ...next.splice(i, 1));
    setSteps(next);
  };
  const addMap = async (path: string | null) => {
    if (path) setSteps([...steps, { kind: 'map', source: path }]);
  };
  const addVideo = async () => {
    try {
      const path = await api.pickVideo();
      if (path) setSteps([...steps, { kind: 'video', source: path }]);
    } catch (error) {
      toast((error as Error).message, 'error');
    }
  };
  const save = async (andPlay: boolean) => {
    setBusy(true);
    try {
      const folder = await installCampaign(draft, previous?.campaign ?? null);
      toast(`"${draft.name}" is in the game: START GAME → CUSTOM.`, 'success');
      if (andPlay) await api.launchCampaign(WORKSHOP_MOD_ID, folder);
      onClose(true);
    } catch (error) {
      toast((error as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };
  const maps = steps.filter((s) => s.kind === 'map').length;

  return (
    <Dialog
      title={previous ? 'Edit campaign' : 'New campaign'}
      width={560}
      onClose={() => onClose(false)}
      footer={
        <>
          <button onClick={() => onClose(false)}>Cancel</button>
          <button disabled={busy || !maps || !draft.name.trim()} onClick={() => void save(false)}>
            Save to game
          </button>
          <button className="primary" disabled={busy || !maps || !draft.name.trim()} onClick={() => void save(true)}>
            <Icon name="play" size={14} /> Save and play
          </button>
        </>
      }
    >
      <Field label="Name">
        <input value={draft.name} maxLength={40} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
      </Field>
      <h3 className="section-title" style={{ marginTop: 12 }}>
        In order
      </h3>
      <div className="list campaign-steps">
        {steps.map((s, i) => (
          <div key={i} className="item">
            <Icon name={s.kind === 'map' ? 'build' : 'play'} size={15} />
            <span className="grow" title={s.source}>
              {fileName(s.source || s.installed || '').replace(/\.mhproject$/i, '')}
              {s.kind === 'video' && <small className="faint"> · video, skipped for now</small>}
            </span>
            <button className="small icon ghost" title="Earlier" disabled={i === 0} onClick={() => move(i, -1)}>
              <Icon name="up" size={14} />
            </button>
            <button className="small icon ghost" title="Later" disabled={i === steps.length - 1} onClick={() => move(i, 1)}>
              <Icon name="down" size={14} />
            </button>
            <button className="small icon ghost" title="Remove" onClick={() => setSteps(steps.filter((_, j) => j !== i))}>
              <Icon name="close" size={14} />
            </button>
          </div>
        ))}
        {!steps.length && <div className="empty">Add maps in the order they are played.</div>}
      </div>
      <div className="row wrap" style={{ marginTop: 10, gap: 6 }}>
        <select value="" onChange={(e) => void addMap(e.target.value || null)} disabled={!recent.length}>
          <option value="">+ Recent map</option>
          {recent.map((r) => (
            <option key={r.path} value={r.path}>
              {r.name.replace(/\.mhproject$/i, '')}
            </option>
          ))}
        </select>
        <button className="small" onClick={() => void api.pickOpen().then(addMap).catch((error) => toast((error as Error).message, 'error'))}>
          <Icon name="folder" size={14} /> Map file…
        </button>
        <button className="small" onClick={() => void addVideo()}>
          <Icon name="play" size={14} /> Video…
        </button>
      </div>
    </Dialog>
  );
}
