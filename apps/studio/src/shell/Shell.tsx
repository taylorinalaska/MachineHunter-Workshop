/**
 * The application window: menu bar, document tabs, the document in front,
 * the bottom panel and the status bar. Features plug in as document kinds and
 * commands; the shell owns the keyboard, dialogs and notifications.
 */
import { useEffect } from 'react';
import { MapEditor } from '../features/map/MapEditor.tsx';
import { registerMapCommands } from '../features/map/commands.ts';
import { installKeybindings } from '../platform/keybindings.ts';
import { closeDialog, useDialogs } from '../platform/dialogs.ts';
import { refreshCommands } from '../platform/commands.ts';
import { useLayout } from '../platform/layout.ts';
import { useSettings } from '../platform/settings.ts';
import { Assets } from '../screens/Assets.tsx';
import { CampaignsCard } from '../screens/Campaigns.tsx';
import { Entities } from '../screens/Entities.tsx';
import { Help } from '../screens/Help.tsx';
import { Home, NewMapDialog, OpenLevelDialog } from '../screens/Home.tsx';
import { Mods } from '../screens/Mods.tsx';
import { DOC_ICONS, useApp } from '../state/app.ts';
import { useEditor } from '../state/editor.ts';
import { Dialog } from '../ui/common.tsx';
import { Icon } from '../ui/icons.tsx';
import { ChecksRunner } from '../workspace/checks.ts';
import { activate, closeTab, dirtyMaps, mapOf, tabTitle } from '../workspace/documents.ts';
import { BottomPanel } from './BottomPanel.tsx';
import { CommandPalette } from './CommandPalette.tsx';
import { MenuBar } from './MenuBar.tsx';
import { ShortcutsDialog } from './Shortcuts.tsx';
import { SettingsPage } from './SettingsPage.tsx';
import { StatusBar } from './StatusBar.tsx';
import { registerShellCommands } from './commands.ts';

function TabStrip() {
  const tabs = useApp((s) => s.tabs);
  const active = useApp((s) => s.active);
  // Titles and dirty dots of the loaded map follow its edits.
  useEditor((s) => s.revision);
  useEditor((s) => s.dirty);
  return (
    <div className="tabstrip" role="tablist">
      {tabs.map((t) => {
        const map = t.kind === 'map' ? mapOf(t.id) : null;
        return (
          <div
            key={t.id}
            role="tab"
            aria-selected={t.id === active}
            className={`doc-tab ${t.id === active ? 'active' : ''} ${t.kind}`}
            title={map?.filePath ?? tabTitle(t.id, t.kind)}
            onClick={() => activate(t.id)}
            onAuxClick={(e) => e.button === 1 && closeTab(t.id)}
          >
            <Icon name={DOC_ICONS[t.kind]} size={14} />
            <span className="name">{tabTitle(t.id, t.kind)}</span>
            {map?.dirty && <i className="dirty" title="Unsaved changes" />}
            {(tabs.length > 1 || t.kind !== 'start') && (
              <button
                className="close"
                title="Close (Ctrl+W)"
                onClick={(e) => {
                  e.stopPropagation();
                  closeTab(t.id);
                }}
              >
                <Icon name="close" size={12} />
              </button>
            )}
          </div>
        );
      })}
      <div className="grow" />
    </div>
  );
}

function Toasts() {
  const toasts = useApp((s) => s.toasts);
  const dismiss = useApp((s) => s.dismiss);
  return (
    <div className="toasts">
      {toasts.map((t) => (
        <div key={t.id} className={`toast ${t.kind}`} onClick={() => dismiss(t.id)}>
          {t.text}
        </div>
      ))}
    </div>
  );
}

function About() {
  const status = useApp((s) => s.status);
  return (
    <Dialog title="About Machine Hunter Studio" width={480} onClose={closeDialog}>
      <p>A modding studio for the 1997 PC release of Machine Hunter: maps, entities, effects, campaigns and mods in one editor.</p>
      <p className="dim" style={{ marginTop: 10 }}>
        Game folder: <code>{status?.root}</code>
      </p>
    </Dialog>
  );
}

function Dialogs() {
  const open = useDialogs((s) => s.open);
  if (open === 'palette') return <CommandPalette />;
  if (open === 'newMap') return <NewMapDialog onClose={closeDialog} />;
  if (open === 'openLevel') return <OpenLevelDialog onClose={closeDialog} />;
  if (open === 'help') return <Help />;
  if (open === 'shortcuts') return <ShortcutsDialog />;
  if (open === 'about') return <About />;
  return null;
}

function CampaignsPage() {
  const status = useApp((s) => s.status);
  const ready = !!(status?.game.executable && status.game.runtime && status.game.movies);
  return (
    <div className="page">
      <header>
        <h1>Campaigns</h1>
      </header>
      <CampaignsCard ready={ready} />
    </div>
  );
}


export function Shell() {
  const tabs = useApp((s) => s.tabs);
  const active = useApp((s) => s.active);
  const bottomOpen = useLayout((s) => s.bottomOpen);
  const hasProject = useEditor((s) => !!s.project);
  const front = tabs.find((t) => t.id === active);

  useEffect(() => {
    const off = [registerShellCommands(), registerMapCommands(), installKeybindings()];
    // Menus and buttons re-read enabled/checked state when the editor, layout or tabs change.
    const subs = [useEditor.subscribe(refreshCommands), useLayout.subscribe(refreshCommands), useApp.subscribe(refreshCommands)];
    return () => [...off, ...subs].forEach((f) => f());
  }, []);

  // Autosave the loaded map while it has unsaved changes (Settings), and when the window is hidden.
  const autosaveSeconds = useSettings((s) => s.autosaveSeconds);
  useEffect(() => {
    const save = () => void useEditor.getState().autosave();
    const timer = autosaveSeconds > 0 ? window.setInterval(save, autosaveSeconds * 1000) : undefined;
    const onHide = () => document.visibilityState === 'hidden' && save();
    document.addEventListener('visibilitychange', onHide);
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (dirtyMaps().length) e.preventDefault();
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, [autosaveSeconds]);

  const mapVisible = front?.kind === 'map' && hasProject;
  return (
    <div className={`shell ${bottomOpen ? 'with-panel' : ''}`}>
      <MenuBar />
      <TabStrip />
      <main className="document">
        {/* The map editor stays mounted so its 3D view survives visits to other tabs. */}
        {hasProject && (
          <div className="doc-host" style={{ display: mapVisible ? 'block' : 'none' }}>
            <MapEditor visible={mapVisible} />
          </div>
        )}
        {front?.kind === 'start' && <Home />}
        {front?.kind === 'entities' && <Entities />}
        {front?.kind === 'assets' && <Assets />}
        {front?.kind === 'mods' && <Mods />}
        {front?.kind === 'campaigns' && <CampaignsPage />}
        {front?.kind === 'settings' && <SettingsPage />}
      </main>
      {bottomOpen && <BottomPanel />}
      <StatusBar />
      <ChecksRunner />
      <Dialogs />
      <Toasts />
    </div>
  );
}
