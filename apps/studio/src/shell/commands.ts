/** Commands that belong to the application rather than to one document. */
import { launchGame } from '../actions.ts';
import { type Command, registerCommands } from '../platform/commands.ts';
import { openDialog } from '../platform/dialogs.ts';
import { setLayout, toggleBottom, useLayout } from '../platform/layout.ts';
import { useApp } from '../state/app.ts';
import { closeTab, cycleTab, mapInFront } from '../workspace/documents.ts';

export function registerShellCommands(): () => void {
  const app = () => useApp.getState();
  const commands: Command[] = [
    { id: 'app.palette', category: 'Help', title: 'Show All Commands', icon: 'search', keys: 'Ctrl+Shift+P,Ctrl+K', run: () => openDialog('palette') },
    { id: 'app.help', category: 'Help', title: 'Help', icon: 'help', keys: 'F1', run: () => openDialog('help') },
    { id: 'app.shortcuts', category: 'Help', title: 'Keyboard Shortcuts', icon: 'help', keys: 'Ctrl+/', run: () => openDialog('shortcuts') },
    { id: 'app.about', category: 'Help', title: 'About Machine Hunter Studio', run: () => openDialog('about') },

    { id: 'go.start', category: 'Go', title: 'Start Page', icon: 'home', keys: 'Ctrl+Shift+H', run: () => app().go('home') },
    { id: 'go.map', category: 'Go', title: 'Back to the Map', icon: 'build', enabled: () => !!app().lastMap && !mapInFront(), run: () => app().go('build') },
    { id: 'go.entities', category: 'Go', title: 'Entity Lab', icon: 'entities', keys: 'Ctrl+Shift+E', run: () => app().go('entities') },
    { id: 'go.assets', category: 'Go', title: 'Asset Browser', icon: 'assets', keys: 'Ctrl+Shift+A', run: () => app().go('assets') },
    { id: 'go.mods', category: 'Go', title: 'Mods', icon: 'mods', keys: 'Ctrl+Shift+M', run: () => app().go('mods') },
    { id: 'go.settings', category: 'Go', title: 'Settings', icon: 'grid', keys: 'Ctrl+,', run: () => app().go('settings') },
    { id: 'go.campaigns', category: 'Go', title: 'Campaigns', icon: 'mission', run: () => app().go('campaigns') },
    { id: 'tab.next', category: 'Go', title: 'Next Tab', keys: 'Ctrl+Tab,Ctrl+PageDown', run: () => cycleTab(1) },
    { id: 'tab.previous', category: 'Go', title: 'Previous Tab', keys: 'Ctrl+Shift+Tab,Ctrl+PageUp', run: () => cycleTab(-1) },
    { id: 'tab.close', category: 'File', title: 'Close Tab', keys: 'Ctrl+W,Ctrl+F4', enabled: () => app().active !== 'start' || app().tabs.length > 1, run: () => void closeTab(app().active) },

    { id: 'view.problems', category: 'View', title: 'Problems', icon: 'warn', keys: 'Ctrl+Shift+U', checked: () => useLayout.getState().bottomOpen && useLayout.getState().bottomTab === 'problems', run: () => toggleBottom('problems') },
    { id: 'view.output', category: 'View', title: 'Output', icon: 'info', checked: () => useLayout.getState().bottomOpen && useLayout.getState().bottomTab === 'output', run: () => toggleBottom('output') },
    { id: 'view.history', category: 'View', title: 'History', icon: 'undo', keys: 'Ctrl+H', checked: () => useLayout.getState().bottomOpen && useLayout.getState().bottomTab === 'history', run: () => toggleBottom('history') },
    { id: 'view.gamelog', category: 'View', title: 'Game Log', icon: 'info', checked: () => useLayout.getState().bottomOpen && useLayout.getState().bottomTab === 'gamelog', run: () => toggleBottom('gamelog') },
    { id: 'view.panel', category: 'View', title: 'Toggle Bottom Panel', keys: 'Ctrl+J', checked: () => useLayout.getState().bottomOpen, run: () => setLayout({ bottomOpen: !useLayout.getState().bottomOpen }) },
    { id: 'view.library', category: 'View', title: 'Library Panel', keys: 'Ctrl+B', enabled: mapInFront, checked: () => useLayout.getState().libraryOpen, run: () => setLayout({ libraryOpen: !useLayout.getState().libraryOpen }) },
    { id: 'view.outline', category: 'View', title: 'Outline', keys: 'Ctrl+Alt+O', enabled: mapInFront, checked: () => useLayout.getState().libraryOpen && useLayout.getState().libraryTab === 'outline', run: () => { const l = useLayout.getState(); setLayout(l.libraryOpen && l.libraryTab === 'outline' ? { libraryTab: 'tool' } : { libraryOpen: true, libraryTab: 'outline' }); } },
    { id: 'view.inspector', category: 'View', title: 'Inspector Panel', keys: 'Ctrl+I', enabled: mapInFront, checked: () => useLayout.getState().inspectorOpen, run: () => setLayout({ inspectorOpen: !useLayout.getState().inspectorOpen }) },
    { id: 'view.focus', category: 'View', title: 'Focus Mode (hide panels)', keys: 'Ctrl+Shift+F', enabled: mapInFront, run: () => {
      const l = useLayout.getState();
      const anyOpen = l.libraryOpen || l.inspectorOpen || l.bottomOpen;
      setLayout(anyOpen ? { libraryOpen: false, inspectorOpen: false, bottomOpen: false } : { libraryOpen: true, inspectorOpen: true });
    } },

    { id: 'play.game', category: 'Play', title: 'Run the Game', icon: 'play', keys: 'Ctrl+F5', enabled: () => !!app().status?.game.runtime, run: launchGame },
  ];
  return registerCommands(commands);
}
