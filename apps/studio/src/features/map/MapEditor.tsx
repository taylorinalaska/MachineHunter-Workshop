/**
 * The map document: tool rail, library (tool options and catalogs), the 3D
 * viewport and the inspector. Shortcuts, menus and the file actions all come
 * from the command registry (features/map/commands.ts); nothing here listens
 * to the keyboard.
 */
import { useEffect, useRef } from 'react';
import { MapView } from '../../engine/map/mapview.ts';
import { eventMarks } from '../../engine/map/events.ts';
import { ToolController } from '../../engine/map/tools.ts';
import { runCommand, useCommands } from '../../platform/commands.ts';
import { setLayout, useLayout } from '../../platform/layout.ts';
import { useSettings } from '../../platform/settings.ts';
import { Library } from './Library.tsx';
import { Outline } from './Outline.tsx';
import { Inspector } from '../../panels/Inspector.tsx';
import { Briefing } from '../../screens/Briefing.tsx';
import { PropEditor } from '../../screens/PropEditor.tsx';
import { useGame } from '../../state/app.ts';
import { useEditor } from '../../state/editor.ts';
import { Icon } from '../../ui/icons.tsx';
import { TOOLS, VIEW_TOGGLES, viewport } from './commands.ts';

function Viewport({ visible }: { visible: boolean }) {
  const game = useGame();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const appliedPalette = useRef<Uint8Array | string | null>(null);

  const project = useEditor((s) => s.project);
  const revision = useEditor((s) => s.revision);
  const libraryRevision = useEditor((s) => s.libraryRevision);
  const group = useEditor((s) => s.group);
  const layer = useEditor((s) => s.layer);
  const view = useEditor((s) => s.view);
  const selection = useEditor((s) => s.selection);
  const pendingTeleporter = useEditor((s) => s.pendingTeleporter);
  const documentId = useEditor((s) => s.documentId);
  const focus = useEditor((s) => s.focus);
  const selectedPath = useEditor((s) => s.selectedPath);
  const walkingPath = useEditor((s) => s.walkingPath);
  const tool = useEditor((s) => s.tool);
  const setActive = useEditor((s) => s.setActive);
  useCommands((s) => s.version);

  useEffect(() => {
    const mapView = new MapView(canvasRef.current!, game);
    viewport.view = mapView;
    viewport.tools = new ToolController(mapView);
    return () => {
      mapView.dispose();
      viewport.view = null;
      viewport.tools = null;
    };
  }, [game]);

  useEffect(() => {
    // The map's own colors, for every view that draws with its theme's palette.
    if (project && appliedPalette.current !== (project.palette?.plt ?? project.baseLevel)) {
      appliedPalette.current = project.palette?.plt ?? project.baseLevel;
      game.setPaletteOverride(project.baseLevel, project.palette);
    }
    if (project && viewport.view) viewport.view.sync({ project, documentId, revision, libraryRevision, group, layer, view, selection, pendingTeleporter, focus, selectedPath, walkingPath });
  }, [game, project, documentId, revision, libraryRevision, group, layer, view, selection, pendingTeleporter, focus, selectedPath, walkingPath, visible]);

  useEffect(() => {
    viewport.view?.setGhost(null);
  }, [tool]);

  // The Events tool shows the open event's places at once.
  const eventId = useEditor((s) => s.event);
  useEffect(() => {
    if (tool !== 'events' || !project) return;
    const e = project.events.find((x) => x.id === eventId);
    viewport.view?.setGhost(e ? { marks: eventMarks(project, e, group, layer) } : null);
  }, [tool, eventId, project, revision, group, layer]);

  const hint = useSettings((s) => s.viewportHint);
  const layers = project?.groups[group]?.layers ?? [];
  return (
    <div className="viewport">
      <canvas ref={canvasRef} tabIndex={0} />
      <div className="layers" title="Layers (Page Up / Page Down)">
        {layers
          .map((l, i) => ({ l, i }))
          .reverse()
          .map(({ l, i }) => (
            <button key={i} className={`small ${i === layer ? 'active' : 'ghost'}`} onClick={() => setActive(group, i)} title={l.name}>
              {i + 1}
            </button>
          ))}
      </div>
      <div className="floating">
        {VIEW_TOGGLES.map((t) => (
          <CommandIcon key={t.key} id={`view.toggle.${t.key}`} />
        ))}
        <CommandIcon id="view.rotate" />
        <CommandIcon id="view.frame" />
      </div>
      {hint && <div className="hud">Right-drag orbit · Middle-drag pan · Wheel zoom</div>}
    </div>
  );
}

/** An icon button for a command: its icon, title, shortcut and checked state. */
export function CommandIcon({ id, size = 16, className = 'icon ghost' }: { id: string; size?: number; className?: string }) {
  useCommands((s) => s.version);
  const c = useCommands.getState().commands.get(id);
  if (!c) return null;
  const checked = c.checked?.();
  const key = c.keys?.split(',')[0];
  return (
    <button className={`${className} ${checked ? 'active' : ''}`} title={key ? `${c.title} (${key})` : c.title} onClick={() => runCommand(id)}>
      <Icon name={c.icon ?? 'info'} size={size} />
    </button>
  );
}

function Rail() {
  return (
    <div className="rail">
      {TOOLS.map((t, i) => (
        <div key={t.id} style={{ display: 'contents' }}>
          {i > 0 && t.section !== TOOLS[i - 1].section && <div className="gap" title={t.section} />}
          <CommandIcon id={`tool.${t.id}`} size={20} className="" />
        </div>
      ))}
      <div className="gap" />
      <CommandIcon id="map.briefing" size={20} className="" />
    </div>
  );
}

function Splitter({ side }: { side: 'library' | 'inspector' }) {
  const onDown = (e: React.PointerEvent) => {
    const startX = e.clientX;
    const layout = useLayout.getState();
    const start = side === 'library' ? layout.libraryWidth : layout.inspectorWidth;
    const move = (m: PointerEvent) => {
      const delta = (m.clientX - startX) * (side === 'library' ? 1 : -1);
      const width = Math.max(220, Math.min(520, start + delta));
      setLayout(side === 'library' ? { libraryWidth: width } : { inspectorWidth: width });
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  return <div className={`resize-handle vertical ${side}`} onPointerDown={onDown} />;
}

export function MapEditor({ visible }: { visible: boolean }) {
  const editingModel = useEditor((s) => s.editingModel);
  const briefingOpen = useEditor((s) => s.briefingOpen);
  const { libraryOpen, libraryTab, inspectorOpen, libraryWidth, inspectorWidth } = useLayout();
  const columns = `50px ${libraryOpen ? `${libraryWidth}px` : '0px'} 1fr ${inspectorOpen ? `${inspectorWidth}px` : '0px'}`;
  return (
    <div className="map-editor" style={{ gridTemplateColumns: columns }}>
      <Rail />
      <div className="dock library">
        {libraryOpen && (
          <div className="dock-stack">
            <div className="dock-tabs">
              <button className={libraryTab === 'tool' ? 'active' : ''} onClick={() => setLayout({ libraryTab: 'tool' })}>
                Tool
              </button>
              <button className={libraryTab === 'outline' ? 'active' : ''} onClick={() => setLayout({ libraryTab: 'outline' })}>
                Outline
              </button>
            </div>
            {libraryTab === 'tool' ? <Library /> : <Outline />}
          </div>
        )}
        {libraryOpen && <Splitter side="library" />}
      </div>
      <Viewport visible={visible} />
      <div className="dock inspector-dock">
        {inspectorOpen && <Splitter side="inspector" />}
        {inspectorOpen && <Inspector />}
      </div>
      {visible && editingModel !== null && <PropEditor />}
      {visible && briefingOpen && <Briefing />}
    </div>
  );
}
