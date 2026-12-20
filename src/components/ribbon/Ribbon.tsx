import { DesktopFileService } from '../../services/desktopFileService';
import { explainSaveError } from '../../lib/saveErrors';
import React, { useState, useRef, useEffect } from 'react';
import {
  FolderOpen,
  FilePlus,
  Clock,
  Save,
  SaveAll,
  FilePen,
  Undo2,
  Redo2,
  Plus,
  Trash2,
  GitFork,
  ArrowRightCircle,
  LayoutGrid,
  Palette,
  Sparkles,
  Download,
  List,
  SlidersHorizontal,
  Maximize2,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Square,
  Circle,
  Type,
  Link2,
  FileText,
  Tag,
  Braces,
  BoxSelect,
  Split,
  ChevronDown,
  Paintbrush,
  CheckSquare,
  Play,
  Eye,
  FolderTree,
  ListOrdered,
  Image as ImageIcon,
  Sigma,
  Layers,
  Search,
  LayoutTemplate,
  History,
  Keyboard,
  Info,
  UnfoldVertical,
  FoldVertical,
  Calendar,
  ChevronUp,
  Pin,
  Settings,
  Lock,
} from 'lucide-react';
import { APP_VERSION } from '../dialogs/AboutDialog';
import { PlannerCounts, ViewSwitcher } from './ViewSwitcher';
import { MindMapEngine } from '../../engine/MindMapEngine';
import { DEFAULT_TAG_VISIBILITY, type TagVisibility } from '../../lib/tagVisibility';
import { useSettings } from '../../lib/settings';
import {
  ActiveNodeInfo,
  LAYOUT_OPTIONS,
  LayoutType,
  SHAPE_OPTIONS,
  ShapeType,
  THEME_PRESETS,
  WorkspaceViewMode,
} from '../../types/mindmap';
import { cn } from '../../lib/utils';
import { fileNameOf } from '../../lib/filePaths';
import logoUrl from '../../assets/zenmind-logo.svg';

export type RibbonTab = 'file' | 'home' | 'insert' | 'pageStyle' | 'view' | 'ai' | 'export';

interface RibbonProps {
  engine: MindMapEngine | null;
  activeNode: ActiveNodeInfo | null;
  canUndo: boolean;
  canRedo: boolean;
  docTitle: string;
  onDocTitleChange: (title: string) => void;
  showOutline: boolean;
  onToggleOutline: () => void;
  showInspector: boolean;
  onToggleInspector: () => void;
  onOpenAIDialog: (mode: 'generate' | 'expand') => void;
  onOpenExportDialog: () => void;
  onNewFile: () => void;
  onSaveFile: () => void;
  /** Save a copy under a new name/location; the tab switches to it (Ctrl+Shift+S) */
  onSaveAs?: () => void;
  /** Rename/move the open file on disk */
  onRenameFile?: () => void;
  /** Rename needs a file on disk (desktop) */
  canRenameFile?: boolean;
  onOpenFile: () => void;
  isFormatPainterActive?: boolean;
  showMiniMap?: boolean;
  onToggleMiniMap?: () => void;
  /** Which badge kinds (quadrant, date, custom tags) are drawn on the mind map. */
  tagVisibility?: TagVisibility;
  onTagVisibilityChange?: (visibility: TagVisibility) => void;
  onOpenNotes?: () => void;
  onOpenTasks?: () => void;
  onOpenStructure?: () => void;
  onImportFolder?: () => void;
  onOpenImageDialog?: () => void;
  onOpenFormulaDialog?: () => void;
  onOpenHyperlinkDialog?: () => void;
  onOpenSearch?: () => void;
  onOpenTemplates?: () => void;
  onOpenHistory?: () => void;
  onOpenShortcuts?: () => void;
  onOpenSettings?: () => void;
  onOpenEncryption?: () => void;
  isEncrypted?: boolean;
  onOpenAbout?: () => void;
  viewMode?: WorkspaceViewMode;
  onViewModeChange?: (mode: WorkspaceViewMode) => void;
  /** Due-today/overdue counts shown on the Daily Planner button. */
  plannerCounts?: PlannerCounts;
  /** Called with the saved path after a desktop quick-export. */
  onExported?: (filePath: string) => void;
  /** Desktop: recently opened or saved files, newest first; the Recent menu shows when set */
  recentFiles?: string[];
  onOpenRecent?: (path: string) => void;
  onClearRecent?: () => void;
}

const TAG_KIND_OPTIONS: { key: keyof TagVisibility; label: string; hint: string }[] = [
  { key: 'quadrant', label: 'Quadrant', hint: 'Covey Q1–Q4 badge' },
  { key: 'date', label: 'Dates', hint: 'Start / due date badge' },
  { key: 'custom', label: 'Custom tags', hint: 'Your tags and callout badges' },
  { key: 'priority', label: 'Priority', hint: 'Priority 1–5 icon' },
  { key: 'progress', label: 'Progress', hint: 'Task progress icon' },
];

const setAllTagKinds = (visible: boolean): TagVisibility =>
  Object.fromEntries(TAG_KIND_OPTIONS.map((opt) => [opt.key, visible])) as unknown as TagVisibility;

export const Ribbon: React.FC<RibbonProps> = ({
  engine,
  activeNode,
  canUndo,
  canRedo,
  docTitle,
  onDocTitleChange,
  showOutline,
  onToggleOutline,
  showInspector,
  onToggleInspector,
  onOpenAIDialog,
  onOpenExportDialog,
  onNewFile,
  onSaveFile,
  onSaveAs,
  onRenameFile,
  canRenameFile = false,
  onOpenFile,
  isFormatPainterActive = false,
  showMiniMap = false,
  onToggleMiniMap,
  tagVisibility = DEFAULT_TAG_VISIBILITY,
  onTagVisibilityChange,
  onOpenNotes,
  onOpenTasks,
  onOpenStructure,
  onImportFolder,
  onOpenImageDialog,
  onOpenFormulaDialog,
  onOpenHyperlinkDialog,
  onOpenSearch,
  onOpenTemplates,
  onOpenHistory,
  onOpenShortcuts,
  onOpenSettings,
  onOpenEncryption,
  isEncrypted = false,
  onOpenAbout,
  viewMode = 'mindmap',
  onViewModeChange,
  plannerCounts,
  onExported,
  recentFiles,
  onOpenRecent,
  onClearRecent,
}) => {
  const [activeTab, setActiveTab] = useState<RibbonTab>('home');
  // Office-style collapsed ribbon: only the tab names show; clicking one shows its
  // commands over the canvas until a command runs or you click elsewhere.
  const [settings, patchSettings] = useSettings();
  const ribbonCollapsed = settings.ribbonCollapsed;
  const ribbonCollapsedRef = useRef(ribbonCollapsed);
  ribbonCollapsedRef.current = ribbonCollapsed;
  const [ribbonPeek, setRibbonPeek] = useState(false);
  const ribbonRef = useRef<HTMLDivElement>(null);
  const [showLayoutMenu, setShowLayoutMenu] = useState(false);
  const [showThemeMenu, setShowThemeMenu] = useState(false);
  const [showShapeMenu, setShowShapeMenu] = useState(false);
  const [showTagsMenu, setShowTagsMenu] = useState(false);
  const [showRecentMenu, setShowRecentMenu] = useState(false);

  const layoutMenuRef = useRef<HTMLDivElement>(null);
  const themeMenuRef = useRef<HTMLDivElement>(null);
  const shapeMenuRef = useRef<HTMLDivElement>(null);
  const tagsMenuRef = useRef<HTMLDivElement>(null);
  const recentMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (layoutMenuRef.current && !layoutMenuRef.current.contains(target)) {
        setShowLayoutMenu(false);
      }
      if (themeMenuRef.current && !themeMenuRef.current.contains(target)) {
        setShowThemeMenu(false);
      }
      if (shapeMenuRef.current && !shapeMenuRef.current.contains(target)) {
        setShowShapeMenu(false);
      }
      if (tagsMenuRef.current && !tagsMenuRef.current.contains(target)) {
        setShowTagsMenu(false);
      }
      if (recentMenuRef.current && !recentMenuRef.current.contains(target)) {
        setShowRecentMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const setCollapsed = (collapsed: boolean) => {
    patchSettings({ ribbonCollapsed: collapsed });
    setRibbonPeek(false);
  };

  const closePeek = () => {
    setRibbonPeek(false);
    setShowLayoutMenu(false);
    setShowThemeMenu(false);
    setShowShapeMenu(false);
    setShowTagsMenu(false);
    setShowRecentMenu(false);
  };

  // Ctrl+F1 toggles the collapsed ribbon, as in Office
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F1' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        patchSettings({ ribbonCollapsed: !ribbonCollapsedRef.current });
        setRibbonPeek(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [patchSettings]);

  // While peeking, a click outside the ribbon or Escape hides the commands again
  useEffect(() => {
    if (!ribbonCollapsed || !ribbonPeek) return;
    const onMouseDown = (e: MouseEvent) => {
      if (ribbonRef.current && !ribbonRef.current.contains(e.target as Node)) closePeek();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closePeek();
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [ribbonCollapsed, ribbonPeek]);

  const handleTabClick = (id: RibbonTab) => {
    if (!ribbonCollapsed) {
      setActiveTab(id);
      return;
    }
    // Collapsed: clicking the open tab again hides it, any other tab shows its commands
    if (ribbonPeek && activeTab === id) {
      closePeek();
    } else {
      setActiveTab(id);
      setRibbonPeek(true);
    }
  };

  /** In the peeked ribbon, running a command hides it again (dropdown triggers and menus stay open). */
  const handleContentClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!ribbonCollapsed || !ribbonPeek) return;
    const target = e.target as HTMLElement;
    if (target.closest('[data-ribbon-keep-open]')) return;
    if (target.closest('button, a, [role="menuitem"]')) closePeek();
  };

  const showRibbonContent = !ribbonCollapsed || ribbonPeek;

  /** Quick-export buttons: report failures the same way the Export dialog does. */
  const runExport = async (format: 'png' | 'svg' | 'pdf' | 'md' | 'json') => {
    try {
      const transparent = format === 'png' || format === 'pdf' ? settings.defaultExportTransparent : false;
      const result = await engine?.export(format, docTitle || 'mind-map', transparent);
      if (result?.filePath) onExported?.(result.filePath);
    } catch (err) {
      console.error('Export failed:', err);
      alert(explainSaveError(err, undefined, 'export').text);
    }
  };

  const toggleLayoutMenu = () => {
    setShowLayoutMenu((prev) => !prev);
    setShowThemeMenu(false);
    setShowShapeMenu(false);
  };

  const toggleThemeMenu = () => {
    setShowThemeMenu((prev) => !prev);
    setShowLayoutMenu(false);
    setShowShapeMenu(false);
  };

  const toggleShapeMenu = () => {
    setShowShapeMenu((prev) => !prev);
    setShowLayoutMenu(false);
    setShowThemeMenu(false);
  };

  const hiddenTagKinds = TAG_KIND_OPTIONS.filter((opt) => !tagVisibility[opt.key]).length;

  const tabs: { id: RibbonTab; label: string }[] = [
    { id: 'file', label: 'File' },
    { id: 'home', label: 'Home' },
    { id: 'insert', label: 'Insert' },
    { id: 'pageStyle', label: 'Page Style' },
    { id: 'view', label: 'View' },
    { id: 'ai', label: 'AI Assistant' },
    { id: 'export', label: 'Export' },
  ];

  const currentLayout = engine?.getLayout() || 'mindMap';
  const currentThemeId = engine?.getThemeId() || 'ocean-breeze';

  return (
    <div ref={ribbonRef} className="relative w-full bg-white border-b border-slate-200 select-none shadow-sm z-50 flex flex-col">
      {/* Top Brand & Quick Access Bar */}
      <div className="h-10 px-4 flex items-center justify-between border-b border-slate-100 bg-slate-50/70">
        <div className="flex items-center gap-3 min-w-0 overflow-hidden">
          <button
            type="button"
            onClick={() => onOpenAbout?.()}
            title={`About ZenMind v${APP_VERSION}`}
            className="flex items-center gap-2 px-1.5 py-0.5 rounded-md hover:bg-slate-200/70 transition-colors cursor-pointer"
          >
            {/* The SVG tile has ~10% transparent padding, so render 28px in a 24px slot */}
            <img src={logoUrl} alt="" aria-hidden="true" draggable={false} className="w-7 h-7 -m-0.5 shrink-0" />
            <span className="font-bold text-sm tracking-tight text-slate-800">ZenMind</span>
            <span className="text-[10px] font-mono font-semibold px-1.5 py-0.2 rounded bg-indigo-50 text-indigo-600 border border-indigo-200/70">
              v{APP_VERSION}
            </span>
          </button>

          <div className="h-4 w-px bg-slate-200 mx-1" />

          {/* Document Title (Editable). The label stays readable by screen readers when it's
              hidden on narrow windows to save room. */}
          <label
            htmlFor="ribbon-map-title"
            className="sr-only sm:not-sr-only text-[10px] font-semibold uppercase tracking-wider text-slate-400 shrink-0 whitespace-nowrap"
          >
            Map title
          </label>
          <input
            id="ribbon-map-title"
            type="text"
            value={docTitle}
            onChange={(e) => onDocTitleChange(e.target.value)}
            title="The map's title, saved inside the file. To rename the file itself, use Rename on the File tab."
            className="text-xs font-medium text-slate-700 bg-transparent hover:bg-white focus:bg-white px-2 py-1 rounded border border-slate-200/70 hover:border-slate-300 focus:border-indigo-400 focus:ring-1 focus:ring-indigo-300 outline-none transition-all max-w-xs min-w-28 flex-1"
            placeholder="Untitled Mind Map"
          />
        </div>

        {/* Workspace view switcher: centered in the free space between the two groups. It never
            shrinks below its own width (so it can't overlap the buttons); the title input gives way. */}
        <div className="flex-1 flex justify-center px-3">
          {onViewModeChange && (
            <ViewSwitcher viewMode={viewMode} onChange={onViewModeChange} plannerCounts={plannerCounts} />
          )}
        </div>

        {/* Quick Action Buttons */}
        <div className="flex items-center gap-1 shrink-0">
          <button aria-label="Undo (Ctrl+Z)"
            onClick={() => engine?.undo()}
            disabled={!canUndo}
            title="Undo (Ctrl+Z)"
            className={cn(
              'p-1.5 rounded hover:bg-slate-200 text-slate-600 transition-colors',
              !canUndo && 'opacity-40 cursor-not-allowed hover:bg-transparent'
            )}
          >
            <Undo2 size={15} />
          </button>
          <button aria-label="Redo (Ctrl+Y)"
            onClick={() => engine?.redo()}
            disabled={!canRedo}
            title="Redo (Ctrl+Y)"
            className={cn(
              'p-1.5 rounded hover:bg-slate-200 text-slate-600 transition-colors',
              !canRedo && 'opacity-40 cursor-not-allowed hover:bg-transparent'
            )}
          >
            <Redo2 size={15} />
          </button>

          <div className="h-4 w-px bg-slate-200 mx-1" />

          <button aria-label={`New Mind Map (${DesktopFileService.newMapShortcut().label})`}
            onClick={onNewFile}
            title={`New Mind Map (${DesktopFileService.newMapShortcut().label})`}
            className="p-1.5 rounded hover:bg-slate-200 text-slate-600 transition-colors"
          >
            <FilePlus size={15} />
          </button>
          <button aria-label="Save Project (.zenmind)"
            onClick={onSaveFile}
            title="Save Project (.zenmind)"
            className="p-1.5 rounded hover:bg-slate-200 text-slate-600 transition-colors"
          >
            <Save size={15} />
          </button>
          <button aria-label="Open Project"
            onClick={onOpenFile}
            title="Open Project"
            className="p-1.5 rounded hover:bg-slate-200 text-slate-600 transition-colors"
          >
            <FolderOpen size={15} />
          </button>

          <button aria-label="Starter Template Gallery"
            onClick={() => onOpenTemplates?.()}
            title="Starter Template Gallery"
            className="flex items-center gap-1 px-2 py-1 rounded hover:bg-slate-200 text-slate-600 text-xs font-medium transition-colors"
          >
            <LayoutTemplate size={14} className="text-indigo-600" />
            <span className="hidden 2xl:inline">Templates</span>
          </button>

          <button aria-label="Version History & Snapshots"
            onClick={() => onOpenHistory?.()}
            title="Version History & Snapshots"
            className="p-1.5 rounded hover:bg-slate-200 text-slate-600 transition-colors"
          >
            <History size={15} />
          </button>

          <button aria-label="Keyboard Shortcuts & Vim Mode (?)"
            onClick={() => onOpenShortcuts?.()}
            title="Keyboard Shortcuts & Vim Mode (?)"
            className="p-1.5 rounded hover:bg-slate-200 text-slate-600 transition-colors"
          >
            <Keyboard size={15} />
          </button>

          <button aria-label="Settings (Ctrl+,)"
            onClick={() => onOpenSettings?.()}
            title="Settings & Preferences (Ctrl+,)"
            className="p-1.5 rounded hover:bg-slate-200 text-slate-600 transition-colors"
          >
            <Settings size={15} />
          </button>

          <button aria-label={`About ZenMind v${APP_VERSION}`}
            onClick={() => onOpenAbout?.()}
            title={`About ZenMind v${APP_VERSION}`}
            className="p-1.5 rounded hover:bg-slate-200 text-slate-600 transition-colors"
          >
            <Info size={15} />
          </button>

          <div className="h-4 w-px bg-slate-200 mx-1" />

          <button aria-label="Toggle Outline View"
            onClick={onToggleOutline}
            title="Toggle Outline View"
            className={cn(
              'flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium transition-all',
              showOutline
                ? 'bg-indigo-50 text-indigo-600 border border-indigo-200'
                : 'hover:bg-slate-200 text-slate-600'
            )}
          >
            <List size={14} />
            <span className="hidden 2xl:inline">Outline</span>
          </button>

          <button aria-label="Toggle Format Inspector"
            onClick={onToggleInspector}
            title="Toggle Format Inspector"
            className={cn(
              'flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium transition-all',
              showInspector
                ? 'bg-indigo-50 text-indigo-600 border border-indigo-200'
                : 'hover:bg-slate-200 text-slate-600'
            )}
          >
            <SlidersHorizontal size={14} />
            <span className="hidden 2xl:inline">Format</span>
          </button>

          <button
            aria-label="AI Brainstorm"
            title="AI Brainstorm"
            onClick={() => onOpenAIDialog('generate')}
            className="flex items-center gap-1.5 px-3 py-1 bg-gradient-to-r from-indigo-600 to-sky-600 hover:from-indigo-700 hover:to-sky-700 text-white rounded-md text-xs font-semibold shadow-sm transition-all ml-1"
          >
            <Sparkles size={13} />
            <span className="hidden xl:inline">AI Brainstorm</span>
          </button>
        </div>
      </div>

      {/* Ribbon Navigation Tabs */}
      <div
        className={cn('flex items-center px-4 bg-white', !ribbonCollapsed && 'border-b border-slate-200')}
        role="tablist"
        aria-label="Ribbon"
      >
        {tabs.map((tab) => {
          const selected = activeTab === tab.id && showRibbonContent;
          return (
            <button
              key={tab.id}
              role="tab"
              aria-selected={selected}
              onClick={() => handleTabClick(tab.id)}
              onDoubleClick={() => setCollapsed(!ribbonCollapsed)}
              title={ribbonCollapsed ? 'Click to show commands, double-click to pin the ribbon' : 'Double-click to collapse the ribbon'}
              className={cn(
                'px-4 py-2 text-xs font-semibold tracking-wide transition-all border-b-2',
                selected
                  ? 'border-indigo-600 text-indigo-600 bg-indigo-50/30'
                  : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              )}
            >
              {tab.label}
            </button>
          );
        })}

        {/* Collapse / pin the ribbon (Ctrl+F1) */}
        {(!ribbonCollapsed || ribbonPeek) && (
          <button
            type="button"
            onClick={() => setCollapsed(!ribbonCollapsed)}
            aria-label={ribbonCollapsed ? 'Pin the ribbon (Ctrl+F1)' : 'Collapse the ribbon (Ctrl+F1)'}
            title={ribbonCollapsed ? 'Pin the ribbon (Ctrl+F1)' : 'Collapse the ribbon (Ctrl+F1)'}
            className="ml-auto p-1.5 rounded-md text-slate-500 hover:text-slate-800 hover:bg-slate-100"
          >
            {ribbonCollapsed ? <Pin size={14} /> : <ChevronUp size={14} />}
          </button>
        )}
      </div>

      {/* Ribbon Toolbar Content Area: inline when pinned, floating over the canvas when peeked */}
      {showRibbonContent && (
      <div
        onClick={handleContentClick}
        className={cn(
          'h-16 px-4 py-2 flex items-center gap-6 overflow-visible',
          ribbonCollapsed
            ? 'absolute left-0 right-0 top-full z-40 bg-slate-50 border-y border-slate-200 shadow-lg'
            : 'bg-slate-50/50'
        )}
      >
        {/* --- FILE TAB --- */}
        {activeTab === 'file' && (
          <>
            {[
              [
                { label: 'New', hint: DesktopFileService.newMapShortcut().label, icon: FilePlus, color: 'text-indigo-600', onClick: onNewFile, title: 'New Mind Map' },
                { label: 'Open', hint: 'Ctrl+O', icon: FolderOpen, color: 'text-amber-500', onClick: onOpenFile, title: 'Open a map file' },
              ],
              [
                { label: 'Save', hint: 'Ctrl+S', icon: Save, color: 'text-emerald-600', onClick: onSaveFile, title: 'Save' },
                { label: 'Save As', hint: 'Ctrl+⇧+S', icon: SaveAll, color: 'text-emerald-600', onClick: onSaveAs, title: 'Save a copy under a new name or location' },
                {
                  label: 'Rename',
                  hint: '',
                  icon: FilePen,
                  color: 'text-sky-600',
                  onClick: onRenameFile,
                  disabled: !canRenameFile,
                  title: canRenameFile ? 'Rename or move the file on disk' : 'Save the map to a file first',
                },
                {
                  label: isEncrypted ? 'Encrypted' : 'Encrypt',
                  hint: '',
                  icon: Lock,
                  color: isEncrypted ? 'text-emerald-600' : 'text-slate-600',
                  onClick: onOpenEncryption,
                  title: isEncrypted
                    ? 'Manage password protection for this map'
                    : 'Encrypt this map with a password',
                },
              ],
              [
                { label: 'Export', hint: '', icon: Download, color: 'text-indigo-600', onClick: onOpenExportDialog, title: 'Export as PNG, SVG, PDF, XMind, Markdown, and more' },
                { label: 'Templates', hint: '', icon: LayoutTemplate, color: 'text-indigo-600', onClick: onOpenTemplates, title: 'Starter Template Gallery' },
                { label: 'History', hint: '', icon: History, color: 'text-slate-600', onClick: onOpenHistory, title: 'Version History & Snapshots' },
                { label: 'Settings', hint: 'Ctrl+,', icon: Settings, color: 'text-slate-600', onClick: onOpenSettings, title: 'Settings & Preferences (Ctrl+,)' },
              ],
            ].map((group, gi, groups) => (
              <div
                key={gi}
                className={cn('flex items-center gap-2', gi < groups.length - 1 && 'pr-4 border-r border-slate-200')}
              >
                {group.map((item) => (
                  <button
                    key={item.label}
                    aria-label={item.title}
                    title={item.title}
                    onClick={() => item.onClick?.()}
                    disabled={('disabled' in item && item.disabled) || !item.onClick}
                    className="flex flex-col items-center justify-center px-3 py-1 rounded-lg hover:bg-white hover:shadow-xs border border-transparent hover:border-slate-200 text-slate-700 transition-all disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:shadow-none disabled:hover:border-transparent disabled:cursor-not-allowed"
                  >
                    <item.icon size={18} className={item.color} />
                    <span className="text-[10px] font-semibold mt-0.5">{item.label}</span>
                    {item.hint && <span className="text-[9px] text-slate-400 font-mono">{item.hint}</span>}
                  </button>
                ))}
                {gi === 0 && recentFiles && (
                  <div ref={recentMenuRef} className="relative">
                    <button
                      data-ribbon-keep-open
                      aria-label="Open a recent file"
                      aria-haspopup="menu"
                      aria-expanded={showRecentMenu}
                      title="Open a recent file"
                      onClick={() => setShowRecentMenu((prev) => !prev)}
                      className="flex flex-col items-center justify-center px-3 py-1 rounded-lg hover:bg-white hover:shadow-xs border border-transparent hover:border-slate-200 text-slate-700 transition-all"
                    >
                      <Clock size={18} className="text-amber-500" />
                      <div className="flex items-center gap-1 mt-0.5">
                        <span className="text-[10px] font-semibold">Recent</span>
                        <ChevronDown size={11} className="text-slate-400" />
                      </div>
                    </button>
                    {showRecentMenu && (
                      <div
                        role="menu"
                        className="absolute top-14 left-0 w-80 bg-white rounded-xl shadow-xl border border-slate-200 p-2 z-50 animate-in fade-in zoom-in-95 duration-150"
                      >
                        <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider px-2 py-1">
                          Recent Files
                        </div>
                        {recentFiles.length === 0 ? (
                          <div className="px-3 py-2 text-xs text-slate-500">Files you open or save appear here.</div>
                        ) : (
                          <>
                            <div className="max-h-72 overflow-y-auto space-y-0.5">
                              {recentFiles.map((path) => (
                                <button
                                  key={path}
                                  role="menuitem"
                                  title={path}
                                  onClick={() => {
                                    setShowRecentMenu(false);
                                    onOpenRecent?.(path);
                                  }}
                                  className="w-full text-left px-3 py-1.5 rounded-lg hover:bg-slate-50 flex flex-col transition-colors"
                                >
                                  <span className="text-xs font-semibold text-slate-700 truncate">{fileNameOf(path)}</span>
                                  {/* rtl keeps the end of a long folder path visible; bdi keeps it in order */}
                                  <span className="text-[10px] text-slate-400 truncate text-left" dir="rtl">
                                    <bdi>{path.slice(0, path.length - fileNameOf(path).length)}</bdi>
                                  </span>
                                </button>
                              ))}
                            </div>
                            <div className="pt-1 mt-1 border-t border-slate-100">
                              <button
                                role="menuitem"
                                onClick={() => {
                                  setShowRecentMenu(false);
                                  onClearRecent?.();
                                }}
                                className="w-full text-center px-2 py-1.5 rounded-lg text-[11px] font-semibold text-slate-500 hover:bg-slate-50 transition-colors"
                              >
                                Clear Recent Files
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
          </>
        )}

        {/* --- HOME TAB --- */}
        {activeTab === 'home' && (
          <>
            {/* Topic Operations Group */}
            <div className="flex items-center gap-2 pr-4 border-r border-slate-200">
              <button aria-label="Add Sibling Topic (Enter)"
                onClick={() => engine?.insertSiblingNode()}
                title="Add Sibling Topic (Enter)"
                className="flex flex-col items-center justify-center px-3 py-1 rounded-lg hover:bg-white hover:shadow-xs border border-transparent hover:border-slate-200 text-slate-700 transition-all"
              >
                <Plus size={18} className="text-indigo-600" />
                <span className="text-[10px] font-semibold mt-0.5">Topic</span>
                <span className="text-[9px] text-slate-400 font-mono">Enter</span>
              </button>

              <button aria-label="Add Subtopic (Tab)"
                onClick={() => engine?.insertChildNode()}
                title="Add Subtopic (Tab)"
                className="flex flex-col items-center justify-center px-3 py-1 rounded-lg hover:bg-white hover:shadow-xs border border-transparent hover:border-slate-200 text-slate-700 transition-all"
              >
                <GitFork size={18} className="text-sky-600" />
                <span className="text-[10px] font-semibold mt-0.5">Subtopic</span>
                <span className="text-[9px] text-slate-400 font-mono">Tab</span>
              </button>

              <button aria-label="Spawn Independent Floating Topic"
                onClick={() => engine?.insertFloatingNode()}
                title="Spawn Independent Floating Topic"
                className="flex flex-col items-center justify-center px-3 py-1 rounded-lg hover:bg-white hover:shadow-xs border border-transparent hover:border-slate-200 text-slate-700 transition-all"
              >
                <Layers size={18} className="text-teal-600" />
                <span className="text-[10px] font-semibold mt-0.5">Floating</span>
                <span className="text-[9px] text-slate-400 font-mono">Idea</span>
              </button>

              <button aria-label="Delete Selected Topic (Delete)"
                onClick={() => engine?.deleteNode()}
                title="Delete Selected Topic (Delete)"
                className="flex flex-col items-center justify-center px-3 py-1 rounded-lg hover:bg-red-50 hover:text-red-700 border border-transparent hover:border-red-200 text-slate-700 transition-all"
              >
                <Trash2 size={18} className="text-red-500" />
                <span className="text-[10px] font-semibold mt-0.5">Delete</span>
                <span className="text-[9px] text-slate-400 font-mono">Del</span>
              </button>

              {/* Format Painter */}
              <button aria-label="Format Painter: Click to copy style, then click target topic"
                onClick={() => {
                  if (isFormatPainterActive) {
                    engine?.endFormatPainter();
                  } else {
                    engine?.startFormatPainter();
                  }
                }}
                title="Format Painter: Click to copy style, then click target topic"
                className={cn(
                  'flex flex-col items-center justify-center px-3 py-1 rounded-lg border transition-all',
                  isFormatPainterActive
                    ? 'bg-amber-100 border-amber-300 text-amber-800 shadow-xs ring-2 ring-amber-400/50'
                    : 'hover:bg-white hover:shadow-xs border-transparent hover:border-slate-200 text-slate-700'
                )}
              >
                <Paintbrush size={18} className={isFormatPainterActive ? 'text-amber-600' : 'text-amber-500'} />
                <span className="text-[10px] font-semibold mt-0.5">Painter</span>
                <span className="text-[9px] text-slate-400 font-mono">{isFormatPainterActive ? 'Active' : 'Copy'}</span>
              </button>
            </div>

            {/* Structure & Layout Dropdown */}
            <div ref={layoutMenuRef} className="relative pr-4 border-r border-slate-200">
              <button
                data-ribbon-keep-open
                onClick={toggleLayoutMenu}
                className="flex flex-col items-center justify-center px-3 py-1 rounded-lg hover:bg-white hover:shadow-xs border border-transparent hover:border-slate-200 text-slate-700 transition-all"
              >
                <LayoutGrid size={18} className="text-indigo-600" />
                <div className="flex items-center gap-1 mt-0.5">
                  <span className="text-[10px] font-semibold">Layout</span>
                  <ChevronDown size={11} className="text-slate-400" />
                </div>
              </button>

              {showLayoutMenu && (
                <div className="absolute top-14 left-0 w-64 bg-white rounded-xl shadow-xl border border-slate-200 p-2 z-50 animate-in fade-in zoom-in-95 duration-150">
                  <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider px-2 py-1">
                    Select Diagram Structure
                  </div>
                  <div className="max-h-72 overflow-y-auto space-y-1">
                    {LAYOUT_OPTIONS.map((layout) => (
                      <button
                        key={layout.id}
                        onClick={() => {
                          engine?.setLayout(layout.id);
                          setShowLayoutMenu(false);
                        }}
                        className={cn(
                          'w-full text-left px-3 py-2 rounded-lg text-xs font-medium flex flex-col transition-colors',
                          currentLayout === layout.id
                            ? 'bg-indigo-50 text-indigo-700 font-semibold'
                            : 'hover:bg-slate-50 text-slate-700'
                        )}
                      >
                        <span className="font-semibold">{layout.name}</span>
                        <span className="text-[10px] text-slate-400">{layout.description}</span>
                      </button>
                    ))}
                  </div>
                  <div className="pt-1 mt-1 border-t border-slate-100">
                    <button
                      onClick={() => {
                        onOpenStructure?.();
                        setShowLayoutMenu(false);
                      }}
                      className="w-full text-center px-2 py-1.5 rounded-lg text-[11px] font-semibold text-indigo-600 hover:bg-indigo-50 transition-colors"
                    >
                      More in Format Sidebar →
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Themes Dropdown */}
            <div ref={themeMenuRef} className="relative pr-4 border-r border-slate-200">
              <button
                data-ribbon-keep-open
                onClick={toggleThemeMenu}
                className="flex flex-col items-center justify-center px-3 py-1 rounded-lg hover:bg-white hover:shadow-xs border border-transparent hover:border-slate-200 text-slate-700 transition-all"
              >
                <Palette size={18} className="text-amber-500" />
                <div className="flex items-center gap-1 mt-0.5">
                  <span className="text-[10px] font-semibold">Theme</span>
                  <ChevronDown size={11} className="text-slate-400" />
                </div>
              </button>

              {showThemeMenu && (
                <div className="absolute top-14 left-0 w-56 bg-white rounded-xl shadow-xl border border-slate-200 p-2 z-50 animate-in fade-in zoom-in-95 duration-150">
                  <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider px-2 py-1">
                    Color Schemes
                  </div>
                  <div className="space-y-1">
                    {THEME_PRESETS.map((theme) => (
                      <button
                        key={theme.id}
                        onClick={() => {
                          engine?.setThemePreset(theme.id);
                          setShowThemeMenu(false);
                        }}
                        className={cn(
                          'w-full text-left px-3 py-2 rounded-lg text-xs font-medium flex items-center justify-between transition-colors',
                          currentThemeId === theme.id
                            ? 'bg-indigo-50 text-indigo-700 font-semibold'
                            : 'hover:bg-slate-50 text-slate-700'
                        )}
                      >
                        <span>{theme.name}</span>
                        <div
                          className="w-4 h-4 rounded-full border border-slate-300"
                          style={{ backgroundColor: theme.previewColor }}
                        />
                      </button>
                    ))}
                  </div>
                  <div className="pt-1 mt-1 border-t border-slate-100">
                    <button
                      onClick={() => {
                        onOpenStructure?.();
                        setShowThemeMenu(false);
                      }}
                      className="w-full text-center px-2 py-1.5 rounded-lg text-[11px] font-semibold text-indigo-600 hover:bg-indigo-50 transition-colors"
                    >
                      All Themes in Format Sidebar →
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Auto Numbering, Expand/Collapse & Align */}
            <div className="flex items-center gap-2 pr-4 border-r border-slate-200">
              <button aria-label="Toggle Hierarchical Numbering (1, 1.1, 1.1.1)"
                onClick={() => engine?.toggleAutoNumbering()}
                title="Toggle Hierarchical Numbering (1, 1.1, 1.1.1)"
                className="flex flex-col items-center justify-center px-3 py-1 rounded-lg hover:bg-white hover:shadow-xs border border-transparent hover:border-slate-200 text-slate-700 transition-all"
              >
                <ListOrdered size={18} className="text-indigo-600" />
                <span className="text-[10px] font-semibold mt-0.5">Numbering</span>
                <span className="text-[9px] text-slate-400 font-mono">1.1.1</span>
              </button>

              <button aria-label="Expand All Branches"
                onClick={() => engine?.expandAll()}
                title="Expand All Branches"
                className="flex flex-col items-center justify-center px-2.5 py-1 rounded-lg hover:bg-white hover:shadow-xs border border-transparent hover:border-slate-200 text-slate-700 transition-all"
              >
                <UnfoldVertical size={18} className="text-sky-600" />
                <span className="text-[10px] font-semibold mt-0.5">Expand</span>
                <span className="text-[9px] text-slate-400 font-mono">All</span>
              </button>

              <button aria-label="Collapse All Branches"
                onClick={() => engine?.collapseAll()}
                title="Collapse All Branches"
                className="flex flex-col items-center justify-center px-2.5 py-1 rounded-lg hover:bg-white hover:shadow-xs border border-transparent hover:border-slate-200 text-slate-700 transition-all"
              >
                <FoldVertical size={18} className="text-amber-600" />
                <span className="text-[10px] font-semibold mt-0.5">Collapse</span>
                <span className="text-[9px] text-slate-400 font-mono">All</span>
              </button>

              <button aria-label="Reset Layout & Tidy Branch Alignment"
                onClick={() => engine?.resetLayout()}
                title="Reset Layout & Tidy Branch Alignment"
                className="flex flex-col items-center justify-center px-3 py-1 rounded-lg hover:bg-white hover:shadow-xs border border-transparent hover:border-slate-200 text-slate-700 transition-all"
              >
                <RotateCcw size={18} className="text-slate-600" />
                <span className="text-[10px] font-semibold mt-0.5">Align</span>
                <span className="text-[9px] text-slate-400 font-mono">Auto</span>
              </button>
            </div>

            {/* Quick Shape Selector */}
            <div ref={shapeMenuRef} className="relative pr-4 border-r border-slate-200">
              <button
                data-ribbon-keep-open
                onClick={toggleShapeMenu}
                className="flex flex-col items-center justify-center px-3 py-1 rounded-lg hover:bg-white hover:shadow-xs border border-transparent hover:border-slate-200 text-slate-700 transition-all"
              >
                <Square size={18} className="text-emerald-600" />
                <div className="flex items-center gap-1 mt-0.5">
                  <span className="text-[10px] font-semibold">Shape</span>
                  <ChevronDown size={11} className="text-slate-400" />
                </div>
              </button>

              {showShapeMenu && (
                <div className="absolute top-14 left-0 w-48 bg-white rounded-xl shadow-xl border border-slate-200 p-2 z-50 animate-in fade-in zoom-in-95 duration-150">
                  <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider px-2 py-1">
                    Topic Shape
                  </div>
                  <div className="space-y-1">
                    {SHAPE_OPTIONS.map((shape) => (
                      <button
                        key={shape.id}
                        onClick={() => {
                          engine?.setNodeShape(shape.id);
                          setShowShapeMenu(false);
                        }}
                        className="w-full text-left px-3 py-1.5 rounded-lg text-xs font-medium hover:bg-slate-50 text-slate-700 transition-colors"
                      >
                        {shape.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Quick Colors */}
            <div className="flex flex-col justify-center gap-1 pr-4 border-r border-slate-200">
              <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Quick Fill</span>
              <div className="flex items-center gap-1">
                {[
                  '#0284c7', // Sky
                  '#059669', // Emerald
                  '#7c3aed', // Purple
                  '#d97706', // Amber
                  '#e11d48', // Rose
                  '#1e293b', // Slate
                  '#ffffff', // White
                ].map((color) => (
                  <button aria-label={`Fill color ${color}`}
                    key={color}
                    onClick={() => {
                      engine?.setNodeStyle('fillColor', color);
                      engine?.setNodeStyle('color', color === '#ffffff' ? '#1e293b' : '#ffffff');
                    }}
                    className="w-5 h-5 rounded-md border border-slate-200 hover:scale-125 transition-transform shadow-xs"
                    style={{ backgroundColor: color }}
                  />
                ))}
              </div>
            </div>

            {/* Format Sidebar Button */}
            <div className="flex items-center">
              <button aria-label="Toggle Format Inspector Sidebar"
                onClick={onToggleInspector}
                title="Toggle Format Inspector Sidebar"
                className={cn(
                  'flex flex-col items-center justify-center px-3 py-1 rounded-lg border transition-all',
                  showInspector
                    ? 'bg-indigo-50 border-indigo-200 text-indigo-700 shadow-xs'
                    : 'hover:bg-white hover:shadow-xs border-transparent hover:border-slate-200 text-slate-700'
                )}
              >
                <SlidersHorizontal size={18} className={showInspector ? 'text-indigo-600' : 'text-slate-600'} />
                <span className="text-[10px] font-semibold mt-0.5">Format</span>
                <span className="text-[9px] text-slate-400 font-mono">Sidebar</span>
              </button>
            </div>
          </>
        )}

        {/* --- INSERT TAB --- */}
        {activeTab === 'insert' && (
          <div className="flex items-center gap-3">
            <button
              onClick={() => engine?.addSummary()}
              className="flex flex-col items-center justify-center px-4 py-1.5 rounded-lg hover:bg-white hover:shadow-xs border border-transparent hover:border-slate-200 text-slate-700 transition-all"
            >
              <Braces size={18} className="text-indigo-600" />
              <span className="text-[10px] font-semibold mt-1">Summary (Brace)</span>
            </button>

            <button
              onClick={() => engine?.addBoundary()}
              className="flex flex-col items-center justify-center px-4 py-1.5 rounded-lg hover:bg-white hover:shadow-xs border border-transparent hover:border-slate-200 text-slate-700 transition-all"
            >
              <BoxSelect size={18} className="text-purple-600" />
              <span className="text-[10px] font-semibold mt-1">Boundary (Frame)</span>
            </button>

            <button
              onClick={() => engine?.addRelationship()}
              className="flex flex-col items-center justify-center px-4 py-1.5 rounded-lg hover:bg-white hover:shadow-xs border border-transparent hover:border-slate-200 text-slate-700 transition-all"
            >
              <ArrowRightCircle size={18} className="text-sky-600" />
              <span className="text-[10px] font-semibold mt-1">Relationship Line</span>
            </button>

            <button aria-label="Spawn an independent floating topic"
              onClick={() => engine?.insertFloatingNode()}
              title="Spawn an independent floating topic"
              className="flex flex-col items-center justify-center px-4 py-1.5 rounded-lg hover:bg-white hover:shadow-xs border border-transparent hover:border-slate-200 text-slate-700 transition-all"
            >
              <Layers size={18} className="text-teal-600" />
              <span className="text-[10px] font-semibold mt-1">Floating Topic</span>
            </button>

            <div className="h-8 w-px bg-slate-200 mx-1" />

            <button aria-label="Attach and resize image on selected topic"
              onClick={() => onOpenImageDialog?.()}
              title="Attach and resize image on selected topic"
              className="flex flex-col items-center justify-center px-3.5 py-1.5 rounded-lg hover:bg-white hover:shadow-xs border border-transparent hover:border-slate-200 text-slate-700 transition-all"
            >
              <ImageIcon size={18} className="text-blue-600" />
              <span className="text-[10px] font-semibold mt-1">Image</span>
            </button>

            <button aria-label="Insert LaTeX mathematical equation"
              onClick={() => onOpenFormulaDialog?.()}
              title="Insert LaTeX mathematical equation"
              className="flex flex-col items-center justify-center px-3.5 py-1.5 rounded-lg hover:bg-white hover:shadow-xs border border-transparent hover:border-slate-200 text-slate-700 transition-all"
            >
              <Sigma size={18} className="text-fuchsia-600" />
              <span className="text-[10px] font-semibold mt-1">Math Formula</span>
            </button>

            <div className="h-8 w-px bg-slate-200 mx-1" />

            <button
              onClick={() => engine?.toggleNodeCheckbox()}
              className="flex flex-col items-center justify-center px-3 py-1.5 rounded-lg hover:bg-white hover:shadow-xs border border-transparent hover:border-slate-200 text-slate-700 transition-all"
            >
              <CheckSquare size={18} className="text-emerald-600" />
              <span className="text-[10px] font-semibold mt-1">Task Checkbox</span>
            </button>

            <button
              onClick={() => onOpenTasks?.()}
              className="flex flex-col items-center justify-center px-3 py-1.5 rounded-lg hover:bg-white hover:shadow-xs border border-transparent hover:border-slate-200 text-slate-700 transition-all"
            >
              <Calendar size={18} className="text-indigo-600" />
              <span className="text-[10px] font-semibold mt-1">Task Dates</span>
            </button>

            <button
              onClick={() => onOpenNotes?.()}
              className="flex flex-col items-center justify-center px-3 py-1.5 rounded-lg hover:bg-white hover:shadow-xs border border-transparent hover:border-slate-200 text-slate-700 transition-all"
            >
              <FileText size={18} className="text-amber-600" />
              <span className="text-[10px] font-semibold mt-1">Topic Notes</span>
            </button>

            <button
              onClick={() => onOpenHyperlinkDialog?.()}
              className="flex flex-col items-center justify-center px-3 py-1.5 rounded-lg hover:bg-white hover:shadow-xs border border-transparent hover:border-slate-200 text-slate-700 transition-all"
            >
              <Link2 size={18} className="text-emerald-600" />
              <span className="text-[10px] font-semibold mt-1">Hyperlink</span>
            </button>

            <div className="h-8 w-px bg-slate-200 mx-1" />

            <button aria-label="Import a directory tree into mind map"
              onClick={() => onImportFolder?.()}
              title="Import a directory tree into mind map"
              className="flex flex-col items-center justify-center px-3 py-1.5 rounded-lg hover:bg-white hover:shadow-xs border border-transparent hover:border-slate-200 text-slate-700 transition-all"
            >
              <FolderTree size={18} className="text-indigo-600" />
              <span className="text-[10px] font-semibold mt-1">Import Folder</span>
            </button>
          </div>
        )}

        {/* --- PAGE STYLE TAB --- */}
        {activeTab === 'pageStyle' && (
          <div className="flex items-center gap-6">
            {/* Rainbow Lines Toggle */}
            <div className="flex items-center gap-2 pr-6 border-r border-slate-200">
              <button
                onClick={() => engine?.toggleRainbowLines()}
                className={cn(
                  'flex items-center gap-2 px-3 py-1.5 border rounded-lg text-xs font-semibold shadow-xs transition-colors',
                  engine?.isRainbowLinesEnabled()
                    ? 'bg-indigo-50 border-indigo-500 text-indigo-700'
                    : 'bg-white border-slate-200 hover:border-indigo-300 text-slate-700'
                )}
              >
                <div className="w-3.5 h-3.5 rounded-full bg-gradient-to-r from-red-500 via-green-500 to-blue-500" />
                <span>Rainbow Branches</span>
              </button>
            </div>

            {/* Branch Line Styles */}
            <div className="flex items-center gap-2 pr-6 border-r border-slate-200">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mr-1">
                Line Style:
              </span>
              {(
                [
                  { id: 'curve', label: 'Curved' },
                  { id: 'straight', label: 'Straight' },
                  { id: 'direct', label: 'Direct' },
                ] as const
              ).map((item) => {
                const isActive = (engine?.getBranchLineStyle() || 'curve') === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => engine?.setBranchLineStyle(item.id)}
                    className={cn(
                      'px-3 py-1 border rounded-md text-xs font-medium transition-colors',
                      isActive
                        ? 'bg-indigo-50 border-indigo-500 text-indigo-700 font-semibold'
                        : 'bg-white border-slate-200 hover:border-indigo-400 text-slate-700'
                    )}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* --- VIEW TAB --- */}
        {activeTab === 'view' && (
          <div className="flex items-center gap-3">
            {/* Pitch / Presentation Mode */}
            <button
              onClick={() => engine?.enterPresentationMode()}
              className="flex items-center gap-2 px-3.5 py-1.5 bg-gradient-to-r from-indigo-600 to-sky-600 text-white rounded-lg text-xs font-semibold shadow-xs hover:opacity-95 transition-opacity"
            >
              <Play size={13} className="fill-white" />
              <span>Pitch Presentation</span>
            </button>

            {/* Mini-map Navigator Toggle */}
            <button
              onClick={() => onToggleMiniMap?.()}
              className={cn(
                'flex items-center gap-1.5 px-3 py-1.5 border rounded-lg text-xs font-medium transition-colors shadow-xs',
                showMiniMap
                  ? 'bg-indigo-50 border-indigo-500 text-indigo-700 font-semibold'
                  : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'
              )}
            >
              <Eye size={14} className={showMiniMap ? 'text-indigo-600' : 'text-slate-600'} />
              <span>Navigator (Mini-Map)</span>
            </button>

            {/* Tag visibility: choose which badges appear on topics */}
            <div className="relative" ref={tagsMenuRef}>
              <button
                aria-label="Choose which tags to show on topics"
                aria-expanded={showTagsMenu}
                data-ribbon-keep-open
                onClick={() => setShowTagsMenu((prev) => !prev)}
                className={cn(
                  'flex items-center gap-1.5 px-3 py-1.5 border rounded-lg text-xs font-medium transition-colors shadow-xs',
                  hiddenTagKinds > 0
                    ? 'bg-indigo-50 border-indigo-500 text-indigo-700 font-semibold'
                    : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'
                )}
                title="Show or hide quadrant, date, custom tag, priority and progress badges on topics"
              >
                <Tag size={14} className="text-indigo-600" />
                <span>Tags</span>
                {hiddenTagKinds > 0 && (
                  <span className="text-[10px] font-semibold px-1.5 rounded-full bg-indigo-100 text-indigo-700">
                    {hiddenTagKinds} hidden
                  </span>
                )}
                <ChevronDown size={12} className="text-slate-400" />
              </button>
              {showTagsMenu && (
                <div data-ribbon-keep-open className="absolute top-10 left-0 w-60 bg-white rounded-xl shadow-xl border border-slate-200 p-2 z-50 animate-in fade-in zoom-in-95 duration-150">
                  <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider px-2 py-1">
                    Show on topics
                  </div>
                  {TAG_KIND_OPTIONS.map((opt) => (
                    <label
                      key={opt.key}
                      className="flex items-center gap-2.5 px-2 py-1.5 rounded-lg hover:bg-slate-50 cursor-pointer text-xs text-slate-700"
                    >
                      <input
                        type="checkbox"
                        checked={tagVisibility[opt.key]}
                        onChange={(e) =>
                          onTagVisibilityChange?.({ ...tagVisibility, [opt.key]: e.target.checked })
                        }
                        className="accent-indigo-600"
                      />
                      <span className="flex flex-col">
                        <span className="font-medium">{opt.label}</span>
                        <span className="text-[10px] text-slate-400">{opt.hint}</span>
                      </span>
                    </label>
                  ))}
                  <div className="flex gap-1 border-t border-slate-100 mt-1 pt-1.5 px-1">
                    <button
                      type="button"
                      onClick={() => onTagVisibilityChange?.(setAllTagKinds(true))}
                      className="flex-1 px-2 py-1 rounded-md text-[11px] font-medium text-slate-600 hover:bg-slate-100"
                    >
                      Show all
                    </button>
                    <button
                      type="button"
                      onClick={() => onTagVisibilityChange?.(setAllTagKinds(false))}
                      className="flex-1 px-2 py-1 rounded-md text-[11px] font-medium text-slate-600 hover:bg-slate-100"
                    >
                      Hide all
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Find & Replace */}
            <button
              onClick={() => onOpenSearch?.()}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg text-xs font-medium text-slate-700 shadow-xs"
              title="Find and Replace (Ctrl+F)"
            >
              <Search size={14} className="text-indigo-600" />
              <span>Find & Replace</span>
            </button>

            {/* Version History */}
            <button
              onClick={() => onOpenHistory?.()}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg text-xs font-medium text-slate-700 shadow-xs"
              title="Version History & Snapshots"
            >
              <History size={14} className="text-indigo-600" />
              <span>Version History</span>
            </button>

            {/* Keyboard & Vim Mode */}
            <button
              onClick={() => onOpenShortcuts?.()}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg text-xs font-medium text-slate-700 shadow-xs"
              title="Keyboard Shortcuts & Vim Mode (?)"
            >
              <Keyboard size={14} className="text-indigo-600" />
              <span>Shortcuts & Vim</span>
            </button>

            <div className="h-6 w-px bg-slate-200 mx-1" />

            {/* Expand All / Collapse All / Level */}
            <button
              onClick={() => engine?.expandAll()}
              className="flex items-center gap-1.5 px-2.5 py-1.5 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg text-xs font-medium text-slate-700 shadow-xs"
              title="Expand All Branches"
            >
              <UnfoldVertical size={14} className="text-sky-600" />
              <span>Expand All</span>
            </button>

            <button
              onClick={() => engine?.collapseAll()}
              className="flex items-center gap-1.5 px-2.5 py-1.5 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg text-xs font-medium text-slate-700 shadow-xs"
              title="Collapse All Branches"
            >
              <FoldVertical size={14} className="text-amber-600" />
              <span>Collapse All</span>
            </button>

            <div className="flex items-center bg-white border border-slate-200 rounded-lg p-0.5 shadow-xs">
              {[1, 2, 3].map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => engine?.expandToLevel(lvl)}
                  title={`Expand to Level ${lvl}`}
                  className="px-2 py-1 rounded-md text-[11px] font-semibold text-slate-600 hover:bg-indigo-50 hover:text-indigo-700 transition-colors"
                >
                  L{lvl}
                </button>
              ))}
            </div>

            <div className="h-6 w-px bg-slate-200 mx-1" />

            <button
              onClick={() => engine?.fitView()}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg text-xs font-medium text-slate-700 shadow-xs"
            >
              <Maximize2 size={14} className="text-indigo-600" />
              <span>Fit Window</span>
            </button>

            <button
              onClick={() => engine?.resetView()}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg text-xs font-medium text-slate-700 shadow-xs"
            >
              <RotateCcw size={14} className="text-slate-600" />
              <span>Reset (100%)</span>
            </button>

            <button aria-label="Zoom In"
              onClick={() => engine?.zoomIn()}
              className="p-2 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg text-slate-700 shadow-xs"
              title="Zoom In"
            >
              <ZoomIn size={14} />
            </button>

            <button aria-label="Zoom Out"
              onClick={() => engine?.zoomOut()}
              className="p-2 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg text-slate-700 shadow-xs"
              title="Zoom Out"
            >
              <ZoomOut size={14} />
            </button>
          </div>
        )}

        {/* --- AI ASSISTANT TAB --- */}
        {activeTab === 'ai' && (
          <div className="flex items-center gap-3">
            <button
              onClick={() => onOpenAIDialog('generate')}
              className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-indigo-600 to-sky-600 text-white rounded-lg text-xs font-semibold shadow-sm hover:opacity-95"
            >
              <Sparkles size={14} />
              <span>Generate Map from Topic</span>
            </button>

            <button
              onClick={() => onOpenAIDialog('expand')}
              className="flex items-center gap-2 px-4 py-2 bg-white border border-indigo-200 text-indigo-700 hover:bg-indigo-50 rounded-lg text-xs font-semibold shadow-xs"
            >
              <GitFork size={14} />
              <span>Expand Selected Topic with AI</span>
            </button>
          </div>
        )}

        {/* --- EXPORT TAB --- */}
        {activeTab === 'export' && (
          <div className="flex items-center gap-2">
            <button
              onClick={() => runExport('png')}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 hover:border-indigo-400 rounded-lg text-xs font-semibold text-slate-700 shadow-xs"
            >
              <Download size={13} className="text-indigo-600" />
              <span>PNG Image</span>
            </button>

            <button
              onClick={() => runExport('svg')}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 hover:border-indigo-400 rounded-lg text-xs font-semibold text-slate-700 shadow-xs"
            >
              <Download size={13} className="text-emerald-600" />
              <span>SVG Vector</span>
            </button>

            <button
              onClick={() => runExport('pdf')}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 hover:border-indigo-400 rounded-lg text-xs font-semibold text-slate-700 shadow-xs"
            >
              <Download size={13} className="text-red-600" />
              <span>PDF Document</span>
            </button>

            <button
              onClick={() => runExport('md')}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 hover:border-indigo-400 rounded-lg text-xs font-semibold text-slate-700 shadow-xs"
            >
              <Download size={13} className="text-slate-600" />
              <span>Markdown (.md)</span>
            </button>

            <button
              onClick={() => runExport('json')}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 hover:border-indigo-400 rounded-lg text-xs font-semibold text-slate-700 shadow-xs"
            >
              <Download size={13} className="text-amber-600" />
              <span>JSON (.json)</span>
            </button>
          </div>
        )}
      </div>
      )}
    </div>
  );
};
