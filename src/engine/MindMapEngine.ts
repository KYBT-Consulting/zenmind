import { FLOATING_TOPIC_STYLE, clearFloatingData } from '../lib/floatingTopic';
import MindMap from 'simple-mind-map';
import {
  ActiveNodeInfo,
  BranchLineStyle,
  CoveyQuadrant,
  LayoutType,
  OuterFrameConfig,
  PriorityLevel,
  ProgressLevel,
  ShapeType,
  THEME_PRESETS,
} from '../types/mindmap';
import { computeCoveyDataPatch, resolveCoveyAttributes } from '../lib/coveyMatrix';
import { MindMapFormatService } from '../services/mindMapFormatService';
import { DesktopFileService, type FileSaveResult } from '../services/desktopFileService';
import { stripHtml } from '../lib/utils';
import { isSafeLink, sanitizeMapData } from '../lib/sanitize';
import { contentSignature } from '../lib/contentSignature';
import { loadTagVisibility, sameTagVisibility, type TagVisibility } from '../lib/tagVisibility';
import { loadSettings, type MousewheelAction, type ZoomStep } from '../lib/settings';
import { applyNumbering } from '../lib/numbering';
import {
  applyInlineMarkdown,
  applyTextHighlightTint,
  CALLOUT_PRESETS,
  CalloutType,
  HIGHLIGHT_TINTS,
  HighlightTint,
} from '../lib/inlineMarkdown';

export interface ContextMenuEventInfo {
  type: 'node' | 'canvas';
  clientX: number;
  clientY: number;
  node: ActiveNodeInfo | null;
}

export interface MindMapEngineCallbacks {
  onActiveNodeChange?: (node: ActiveNodeInfo | null) => void;
  onDataChange?: (data: any) => void;
  onScaleChange?: (scale: number) => void;
  onHistoryChange?: (state: { canUndo: boolean; canRedo: boolean }) => void;
  onFormatPainterChange?: (isActive: boolean) => void;
  onPresentationModeChange?: (isActive: boolean) => void;
  onContextMenu?: (event: ContextMenuEventInfo) => void;
  onNodeDateClick?: (node: ActiveNodeInfo) => void;
  /** A relationship line was selected (true) or deselected (false). */
  onRelationshipSelectChange?: (selected: boolean) => void;
  /** Fired once, after the first tree render completes (the map is laid out and stable). */
  onFirstRender?: (engine: MindMapEngine) => void;
  onError?: (error: any) => void;
}

export const DEFAULT_INITIAL_DATA = {
  data: {
    text: 'Central Topic',
    expand: true,
  },
  children: [
    {
      data: {
        text: 'Core Goals',
        expand: true,
      },
      children: [
        { data: { text: 'Performance & Speed' } },
        { data: { text: 'Cross-platform Simplicity' } },
      ],
    },
    {
      data: {
        text: 'Key Features',
        expand: true,
      },
      children: [
        { data: { text: 'Office-style Ribbon' } },
        { data: { text: 'Outline & Canvas Sync' } },
        { data: { text: 'AI Idea Generation' } },
      ],
    },
    {
      data: {
        text: 'Target Platforms',
        expand: true,
      },
      children: [
        { data: { text: 'Linux Desktop' } },
        { data: { text: 'Windows Desktop' } },
        { data: { text: 'macOS (via CI/CD)' } },
        { data: { text: 'Mobile & Web PWA' } },
      ],
    },
  ],
};

export class MindMapEngine {
  private mindMap: MindMap | null = null;
  private container: HTMLElement;
  private callbacks: MindMapEngineCallbacks;
  private currentLayout: LayoutType = 'mindMap';
  private currentThemeId: string = 'ocean-breeze';
  private rainbowLinesEnabled: boolean = false;
  private isAutoNumbering: boolean = false;
  private active: boolean = true;
  private hasRenderedOnce: boolean = false;
  private numberPrefixes: Map<string, string> = new Map();
  private timers = new Set<ReturnType<typeof setTimeout>>();

  constructor(container: HTMLElement, callbacks: MindMapEngineCallbacks = {}, initialData?: any) {
    this.container = container;
    this.callbacks = callbacks;
    this.init(initialData || DEFAULT_INITIAL_DATA);
  }

  private init(data: any) {
    const initialTheme = THEME_PRESETS[0];
    const isFullDoc = data && typeof data === 'object' && data.root && typeof data.root === 'object';
    const treeData = isFullDoc ? data.root : data;
    if (isFullDoc && data.layout) {
      this.currentLayout = data.layout;
    }
    const themeTemplate = (isFullDoc && data.theme?.template) || 'default';
    const themeConfig =
      isFullDoc && data.theme?.config && typeof data.theme.config === 'object'
        ? { ...initialTheme.config, ...data.theme.config }
        : initialTheme.config;
    if (isFullDoc && data.theme?.config) {
      const matchedPreset = THEME_PRESETS.find(
        (p) =>
          p.config.backgroundColor === data.theme.config.backgroundColor &&
          p.config.lineColor === data.theme.config.lineColor
      );
      if (matchedPreset) {
        this.currentThemeId = matchedPreset.id;
      }
    }

    const appSettings = loadSettings();

    this.mindMap = new MindMap({
      el: this.container,
      data: treeData,
      layout: this.currentLayout,
      theme: themeTemplate,
      themeConfig,
      defaultInsertSecondLevelNodeText: 'Main Topic',
      defaultInsertBelowSecondLevelNodeText: 'Subtopic',
      defaultGeneralizationText: 'Summary',
      defaultAssociativeLineText: 'Relationship',
      defaultOuterFrameText: 'Boundary',
      fitPadding: 60,
      scaleRatio: appSettings.zoomStep,
      mousewheelAction: appSettings.mousewheelAction,
      mousewheelZoomActionReverse: appSettings.reverseScrollZoom,
      minZoomRatio: 20,
      maxZoomRatio: 400,
      textAutoWrapWidth: 400,
      isShowCreateChildBtnIcon: true,
      enableCtrlKeyNodeSelection: true,
      enableDragModifyNodeWidth: true,
      enableEditFormulaInRichTextEdit: true,
      transformRichTextOnExitEdit: (html: string) =>
        loadSettings().inlineMarkdownEnabled ? applyInlineMarkdown(html) : html,
      // Several engines can be mounted at once (tabs); the library listens for
      // keys on window, so only the active engine may react to shortcuts.
      customCheckEnableShortcut: (e: KeyboardEvent) => {
        if (!this.active || !this.mindMap) return false;
        const target = e.target as HTMLElement;
        if (target === document.body) return true;
        // The canvas container is focusable and has focus after a click on the map
        if (target === this.container) return true;
        return this.mindMap.editNodeClassList.some((c) => target.classList?.contains(c));
      },
      // Read by the vendored tag renderer to hide quadrant/date/custom badges
      tagVisibility: loadTagVisibility(),
      enableFreeDrag: true, // Allows freely dragging nodes and floating topics anywhere on canvas
      // Dropping a floating topic onto or beside a topic attaches it there; without this it would keep
      // its floating flag and fixed position, so it would still render detached with a hidden line.
      beforeDragEnd: ({ overlapNodeUid, prevNodeUid, nextNodeUid, beingDragNodeList }: any) => {
        if (overlapNodeUid || prevNodeUid || nextNodeUid) {
          for (const node of beingDragNodeList || []) {
            if (!node.getData?.('isFloating')) continue;
            clearFloatingData(node.nodeData.data);
            node.customLeft = undefined;
            node.customTop = undefined;
          }
        }
        return false;
      },
      errorHandler: (code: string, err: any) => {
        console.error('MindMap error:', code, err);
        this.callbacks.onError?.({ code, err });
      },
    });

    this.bindEvents();

    if (isFullDoc && data.rainbowLines) {
      this.toggleRainbowLines(true);
    }

    // Trigger initial scale and layout fit
    this.later(() => {
      this.fitView();
      if (this.callbacks.onScaleChange && this.mindMap?.view) {
        this.callbacks.onScaleChange(Math.round(this.mindMap.view.scale * 100));
      }
    }, 150);
  }

  private bindEvents() {
    if (!this.mindMap) return;

    // Relationship line selection (drives the canvas hint about its drag handles)
    this.mindMap.on('associative_line_click', () => {
      this.callbacks.onRelationshipSelectChange?.(true);
    });
    this.mindMap.on('associative_line_deactivate', () => {
      this.callbacks.onRelationshipSelectChange?.(false);
    });

    // Node active change
    this.mindMap.on('node_active', (node: any, activeList: any[]) => {
      if (!node || !activeList || activeList.length === 0) {
        this.callbacks.onActiveNodeChange?.(null);
        return;
      }
      this.callbacks.onActiveNodeChange?.(this.extractActiveNodeInfo(node));
    });

    // Node click/body click clears active
    this.mindMap.on('draw_click', () => {
      if (this.mindMap?.renderer?.activeNodeList?.length === 0) {
        this.callbacks.onActiveNodeChange?.(null);
      }
    });

    // In-place text editing finished or tree re-rendered
    this.mindMap.on('hide_text_edit', () => {
      const active = this.getActiveNode();
      if (active) {
        this.callbacks.onActiveNodeChange?.(this.extractActiveNodeInfo(active));
      }
    });

    this.mindMap.on('node_tree_render_end', () => {
      if (!this.hasRenderedOnce) {
        this.hasRenderedOnce = true;
        this.callbacks.onFirstRender?.(this);
      }
      const active = this.getActiveNode();
      if (active) {
        this.callbacks.onActiveNodeChange?.(this.extractActiveNodeInfo(active));
      }
    });

    // Data changes
    this.mindMap.on('data_change', (data: any) => {
      this.callbacks.onDataChange?.(data);
    });

    // Zoom/scale changes
    this.mindMap.on('scale', (scale: number) => {
      this.callbacks.onScaleChange?.(Math.round(scale * 100));
    });

    // History changes (undo/redo)
    this.mindMap.on('back_forward', (index: number, length: number) => {
      this.callbacks.onHistoryChange?.({
        canUndo: index > 0,
        canRedo: index < length - 1,
      });
    });

    // Format painter events
    this.mindMap.on('painter_start', () => {
      this.callbacks.onFormatPainterChange?.(true);
    });

    this.mindMap.on('painter_end', () => {
      this.callbacks.onFormatPainterChange?.(false);
    });

    // Presentation mode exit event
    this.mindMap.on('exit_demonstrate', () => {
      this.callbacks.onPresentationModeChange?.(false);
    });

    // Interactive icon click: cycle progress or toggle task state directly on canvas
    this.mindMap.on('node_icon_click', (node: any, iconName: string, event: any) => {
      if (typeof iconName === 'string' && iconName.startsWith('progress_')) {
        event?.stopPropagation?.();
        const cycle = ['progress_0', 'progress_25', 'progress_50', 'progress_75', 'progress_100'];
        const currentIdx = cycle.indexOf(iconName);
        const nextIcon = currentIdx >= 0 && currentIdx < cycle.length - 1 ? cycle[currentIdx + 1] : cycle[0];
        const currentIcons: string[] = (node.getData('icon') || []).filter((i: string) => !i.startsWith('progress_'));
        node.setIcon([...currentIcons, nextIcon]);
        this.callbacks.onActiveNodeChange?.(this.extractActiveNodeInfo(node));
      }
    });

    // Interactive date or Covey quadrant badge click on canvas
    const handleTaskBadgeClick = (node: any) => {
      if (!node) return;
      this.activateNode(node);
      const info = this.extractActiveNodeInfo(node);
      this.callbacks.onActiveNodeChange?.(info);
      this.callbacks.onNodeDateClick?.(info);
    };
    this.mindMap.on('node_date_click', handleTaskBadgeClick);
    this.mindMap.on('node_quadrant_click', handleTaskBadgeClick);

    // Right-click context menu on a topic node
    this.mindMap.on('node_contextmenu', (e: MouseEvent, node: any) => {
      e?.preventDefault?.();
      e?.stopPropagation?.();
      const info = node ? this.extractActiveNodeInfo(node) : null;
      this.callbacks.onContextMenu?.({
        type: 'node',
        clientX: e?.clientX ?? 0,
        clientY: e?.clientY ?? 0,
        node: info,
      });
    });

    // Right-click context menu on empty canvas background
    this.mindMap.on('contextmenu', (e: MouseEvent) => {
      e?.preventDefault?.();
      this.callbacks.onContextMenu?.({
        type: 'canvas',
        clientX: e?.clientX ?? 0,
        clientY: e?.clientY ?? 0,
        node: null,
      });
    });
  }

  private extractActiveNodeInfo(node: any): ActiveNodeInfo {
    const data = node.nodeData?.data || {};
    let rect;
    try {
      rect = node.getRect?.();
    } catch {
      rect = undefined;
    }

    const covey = resolveCoveyAttributes(data);

    return {
      uid: node.uid,
      text: stripHtml(data.text || ''),
      isRoot: !!node.isRoot,
      shape: data.shape || node.getStyle?.('shape') || 'roundedRectangle',
      fillColor: data.fillColor || node.getStyle?.('fillColor'),
      color: data.color || node.getStyle?.('color'),
      borderColor: data.borderColor || node.getStyle?.('borderColor'),
      borderWidth: data.borderWidth || node.getStyle?.('borderWidth'),
      fontSize: data.fontSize || node.getStyle?.('fontSize'),
      fontFamily: data.fontFamily || undefined,
      fontWeight: data.fontWeight || node.getStyle?.('fontWeight'),
      fontStyle: data.fontStyle || node.getStyle?.('fontStyle'),
      textDecoration: data.textDecoration || node.getStyle?.('textDecoration'),
      textAlign: data.textAlign || node.getStyle?.('textAlign'),
      note: data.note || '',
      hyperlink: data.hyperlink || '',
      hyperlinkTitle: data.hyperlinkTitle || '',
      tag: data.tag || [],
      icon: data.icon || [],
      startDate: data.startDate || undefined,
      endDate: data.endDate || undefined,
      startTime: data.startTime || undefined,
      endTime: data.endTime || undefined,
      urgent: covey.urgent,
      important: covey.important,
      quadrant: covey.quadrant,
      customLeft: data.customLeft,
      customTop: data.customTop,
      image: data.image
        ? {
            url: data.image,
            title: data.imageTitle || '',
            width: data.imageSize?.width,
            height: data.imageSize?.height,
          }
        : undefined,
      isFloating: !!data.isFloating,
      rect,
      outerFrame: data.outerFrame || undefined,
    };
  }

  // --- Node Operations ---

  insertChildNode() {
    this.mindMap?.execCommand('INSERT_CHILD_NODE');
  }

  insertSiblingNode() {
    this.mindMap?.execCommand('INSERT_NODE');
  }

  insertParentNode() {
    this.mindMap?.execCommand('INSERT_PARENT_NODE');
  }

  deleteNode() {
    this.mindMap?.execCommand('REMOVE_NODE');
  }

  deleteOnlyCurrentNode() {
    this.mindMap?.execCommand('REMOVE_CURRENT_NODE');
  }

  expandAll() {
    this.mindMap?.execCommand('EXPAND_ALL');
  }

  collapseAll() {
    this.mindMap?.execCommand('UNEXPAND_ALL');
  }

  expandToLevel(level: number) {
    this.mindMap?.execCommand('UNEXPAND_TO_LEVEL', level);
  }

  toggleNodeExpand() {
    const renderer = this.mindMap?.renderer;
    if (renderer?.toggleActiveExpand) {
      renderer.toggleActiveExpand();
    } else {
      const node = this.getActiveNode();
      if (node) {
        const current = node.getData?.('expand') !== false;
        this.mindMap?.execCommand('SET_NODE_EXPAND', node, !current);
      }
    }
  }

  copyNode() {
    this.mindMap?.renderer.copy?.();
  }

  cutNode() {
    this.mindMap?.renderer.cut?.();
  }

  pasteNode() {
    this.mindMap?.renderer.paste?.();
  }

  duplicateNode() {
    const renderer = this.mindMap?.renderer;
    if (!this.mindMap || !renderer) return;
    const active = this.getActiveNode();
    if (!active || active.isRoot) return;
    const copied = renderer.copyNode?.();
    if (copied && copied.length > 0) {
      this.mindMap.execCommand('INSERT_MULTI_NODE', [active], copied);
    }
  }

  moveNodeUp() {
    this.mindMap?.execCommand('UP_NODE');
  }

  moveNodeDown() {
    this.mindMap?.execCommand('DOWN_NODE');
  }

  addSummary(text: string = 'Summary') {
    this.mindMap?.execCommand('ADD_GENERALIZATION', { text });
  }

  addBoundary(config?: OuterFrameConfig) {
    const defaultConfig: OuterFrameConfig = {
      radius: 8,
      strokeWidth: 2,
      strokeColor: '#4f46e5',
      strokeDasharray: '5,5',
      fill: 'rgba(79, 70, 229, 0.08)',
      text: '',
      ...config,
    };
    this.mindMap?.execCommand('ADD_OUTER_FRAME', null, defaultConfig);
    const active = this.getActiveNode();
    if (active) {
      this.callbacks.onActiveNodeChange?.(this.extractActiveNodeInfo(active));
    }
  }

  updateBoundary(config: OuterFrameConfig) {
    if (this.mindMap?.outerFrame) {
      this.mindMap.outerFrame.updateActiveOuterFrame(config);
    }
    const active = this.getActiveNode();
    if (active) {
      this.callbacks.onActiveNodeChange?.(this.extractActiveNodeInfo(active));
    }
  }

  removeBoundary() {
    if (this.mindMap?.outerFrame) {
      this.mindMap.outerFrame.removeActiveOuterFrame();
    }
    const node = this.getActiveNode();
    if (node) {
      this.mindMap?.execCommand('SET_NODE_DATA', node, { outerFrame: null });
      this.mindMap?.outerFrame?.renderOuterFrames?.();
      this.callbacks.onActiveNodeChange?.(this.extractActiveNodeInfo(node));
    }
  }

  addRelationship() {
    this.mindMap?.associativeLine?.createLineFromActiveNode();
  }

  removeRelationship() {
    if (this.mindMap?.associativeLine) {
      this.mindMap.associativeLine.removeLine();
    }
  }

  /** Select a node by uid and optionally bring it into view. Returns false if no such node exists. */
  selectNodeByUid(uid: string, centerOnCanvas: boolean = true): boolean {
    const renderer = this.mindMap?.renderer;
    if (!renderer) return false;
    let node = renderer.findNodeByUid?.(uid);
    if (!node && typeof renderer.expandToNodeUid === 'function') {
      renderer.expandToNodeUid(uid, () => {
        const target = renderer.findNodeByUid?.(uid);
        if (target) {
          this.activateNode(target);
          if (centerOnCanvas) {
            renderer.moveNodeToCenter?.(target);
          }
          this.callbacks.onActiveNodeChange?.(this.extractActiveNodeInfo(target));
        }
      });
      return true;
    }
    if (!node) return false;
    this.activateNode(node);
    if (centerOnCanvas) {
      renderer.moveNodeToCenter?.(node);
    }
    this.callbacks.onActiveNodeChange?.(this.extractActiveNodeInfo(node));
    return true;
  }

  /**
   * Makes `node` the only selected node, the way clicking it on the canvas does. `renderer.setNodeActive`
   * alone only restyles the node: it leaves `activeNodeList` empty, so every action on "the selected
   * node" (the inspector's buttons, Clear Dates, styles…) would silently do nothing.
   */
  private activateNode(node: any) {
    const renderer = this.mindMap?.renderer;
    if (!renderer) return;
    renderer.clearActiveNodeList?.();
    renderer.addNodeToActiveList?.(node, true);
    renderer.emitNodeActiveEvent?.(node);
  }

  /**
   * Resolves rendered node instances by uid and runs `fn` with them (null for a uid that doesn't exist).
   * Nodes inside collapsed branches have no rendered instance, so their ancestors are expanded first and
   * `fn` runs once that render completes — i.e. `fn` may run asynchronously.
   */
  private withNodes(uids: string[], fn: (nodes: any[]) => void) {
    const find = (uid: string) => this.mindMap?.renderer.findNodeByUid?.(uid) || null;
    const run = (tried: Set<string>) => {
      const renderer = this.mindMap?.renderer;
      if (!renderer) return; // engine destroyed while waiting for a render
      const missing = uids.find((uid) => !tried.has(uid) && !find(uid));
      if (missing && typeof renderer.expandToNodeUid === 'function') {
        tried.add(missing);
        renderer.expandToNodeUid(missing, () => run(tried));
        return;
      }
      fn(uids.map(find));
    };
    run(new Set());
  }

  /** Runs `fn` with the node `targetUid` (default: the active node), expanding collapsed ancestors if needed. */
  private withNode(targetUid: string | undefined, fn: (node: any) => void) {
    if (!targetUid) {
      const active = this.getActiveNode();
      if (active) fn(active);
      return;
    }
    this.withNodes([targetUid], ([node]) => {
      if (node) fn(node);
    });
  }

  /** True when `uid` is somewhere below `nodeData` in the tree. */
  private static subtreeContainsUid(nodeData: any, uid: string): boolean {
    return (nodeData?.children || []).some(
      (child: any) => child?.data?.uid === uid || MindMapEngine.subtreeContainsUid(child, uid)
    );
  }

  /** Add several child topics under a node (by uid, default: the active node) as one undoable step. */
  addChildTopics(texts: string[], parentUid?: string): boolean {
    if (!this.mindMap || texts.length === 0) return false;
    this.withNode(parentUid, (parent) => {
      this.mindMap?.execCommand('INSERT_MULTI_CHILD_NODE', [parent], texts.map((text) => ({ data: { text } })));
    });
    return true;
  }

  /** Adds a single child topic (or first-level branch when parentUid === 'root') with optional initial data. */
  addChildNodeWithData(parentUid: string | 'root', data: Record<string, any>): boolean {
    const renderer = this.mindMap?.renderer;
    if (!this.mindMap || !renderer) return false;
    if (parentUid === 'root') {
      this.mindMap.execCommand('INSERT_CHILD_NODE', false, [renderer.root], data);
      return true;
    }
    this.withNode(parentUid, (parent) => {
      this.mindMap?.execCommand('INSERT_CHILD_NODE', false, [parent], data);
    });
    return true;
  }

  /**
   * Moves a node into another parent branch, placed before `beforeNodeUid` when given (else appended).
   * Refuses moves that would put a node inside its own subtree, and treats "before itself" as a no-op.
   */
  moveNodeToBranch(nodeUid: string, targetBranchUid: string, beforeNodeUid?: string): boolean {
    const renderer = this.mindMap?.renderer;
    if (!this.mindMap || !renderer || nodeUid === targetBranchUid || beforeNodeUid === nodeUid) return false;
    const uids = [nodeUid];
    if (targetBranchUid !== 'root') uids.push(targetBranchUid);
    if (beforeNodeUid) uids.push(beforeNodeUid);
    this.withNodes(uids, ([node, ...rest]) => {
      if (!node || node.isRoot) return;
      const targetBranch = targetBranchUid === 'root' ? this.mindMap?.renderer?.root : rest[0];
      const beforeNode = beforeNodeUid ? rest[rest.length - 1] : null;
      // Moving a node before/under one of its own descendants would detach the whole subtree.
      if (MindMapEngine.subtreeContainsUid(node.nodeData, targetBranchUid)) return;
      if (beforeNodeUid && MindMapEngine.subtreeContainsUid(node.nodeData, beforeNodeUid)) return;
      if (beforeNode && !beforeNode.isRoot) {
        this.mindMap?.execCommand('INSERT_BEFORE', node, beforeNode);
      } else if (targetBranch) {
        this.mindMap?.execCommand('MOVE_NODE_TO', node, targetBranch);
      }
    });
    return true;
  }

  /** Deletes a specific node by uid. */
  deleteNodeByUid(uid: string): boolean {
    if (!this.mindMap) return false;
    this.withNode(uid, (node) => {
      if (!node.isRoot) this.mindMap?.execCommand('REMOVE_NODE', [node]);
    });
    return true;
  }

  getActiveNode(): any {
    return this.mindMap?.renderer?.activeNodeList?.[0] || null;
  }

  /** Sets the active topic's (or specified uid's) text. `text` is plain text: it is escaped, never interpreted as markup. */
  setNodeText(text: string, targetUid?: string) {
    this.withNode(targetUid, (node) => {
      if (this.mindMap?.richText) {
        const escaped = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        this.mindMap?.execCommand('SET_NODE_TEXT', node, `<p>${escaped}</p>`, true);
      } else {
        this.mindMap?.execCommand('SET_NODE_TEXT', node, text);
      }
      this.notifyIfActive(node);
    });
  }

  /** Re-publishes inspector state when `node` is the selected node. */
  private notifyIfActive(node: any) {
    if (this.getActiveNode()?.uid === node.uid) {
      this.callbacks.onActiveNodeChange?.(this.extractActiveNodeInfo(node));
    }
  }

  setNodeShape(shape: ShapeType) {
    const list = this.mindMap?.renderer?.activeNodeList || [];
    if (list.length > 0) {
      list.forEach((node: any) => {
        this.mindMap?.execCommand('SET_NODE_STYLE', node, 'shape', shape);
      });
      const active = this.getActiveNode();
      if (active) {
        this.callbacks.onActiveNodeChange?.(this.extractActiveNodeInfo(active));
      }
    }
  }

  setNodeStyle(property: string, value: any) {
    const list = this.mindMap?.renderer?.activeNodeList || [];
    if (list.length > 0) {
      list.forEach((node: any) => {
        this.mindMap?.execCommand('SET_NODE_STYLE', node, property, value);
      });
      const active = this.getActiveNode();
      if (active) {
        this.callbacks.onActiveNodeChange?.(this.extractActiveNodeInfo(active));
      }
    }
  }

  /** Apply several style properties as a single undo step; undefined resets a property to the theme. */
  setNodeStyles(style: Record<string, any>) {
    const list = this.mindMap?.renderer?.activeNodeList || [];
    if (list.length > 0) {
      list.forEach((node: any) => {
        this.mindMap?.execCommand('SET_NODE_STYLES', node, style);
      });
      const active = this.getActiveNode();
      if (active) {
        this.callbacks.onActiveNodeChange?.(this.extractActiveNodeInfo(active));
      }
    }
  }

  setNodeNote(note: string) {
    this.getActiveNode()?.setNote(note);
  }

  /** Returns false (and changes nothing) if the link uses a scheme other than http(s)/mailto/tel. Empty string clears the link. */
  setNodeHyperlink(link: string, title?: string): boolean {
    link = link.trim();
    if (link && !isSafeLink(link)) return false;
    const resolvedTitle = link ? title?.trim() || link : '';
    const node = this.getActiveNode();
    if (node) {
      node.setHyperlink(link, resolvedTitle);
      this.callbacks.onActiveNodeChange?.(this.extractActiveNodeInfo(node));
    }
    return true;
  }

  /** Shows or hides badge kinds (quadrant, date, custom tags) on every topic. View-only; map data is untouched. */
  setTagVisibility(visibility: TagVisibility) {
    if (!this.mindMap) return;
    const current = this.mindMap.opt.tagVisibility as TagVisibility | undefined;
    if (current && sameTagVisibility(current, visibility)) return;
    this.mindMap.opt.tagVisibility = { ...visibility };
    this.mindMap.reRender();
  }

  /** Updates live canvas wheel and zoom interaction preferences without re-rendering. */
  setCanvasInteraction(opts: {
    mousewheelAction: MousewheelAction;
    zoomStep: ZoomStep;
    reverseScrollZoom: boolean;
  }) {
    if (!this.mindMap) return;
    this.mindMap.opt.mousewheelAction = opts.mousewheelAction;
    this.mindMap.opt.scaleRatio = opts.zoomStep;
    this.mindMap.opt.mousewheelZoomActionReverse = opts.reverseScrollZoom;
  }

  setNodeTags(tags: string[]) {
    this.getActiveNode()?.setTag(tags);
  }

  setNodePriority(priority: PriorityLevel | null, targetUid?: string) {
    this.withNode(targetUid, (node) => {
      const currentIcons: string[] = (node.getData('icon') || []).filter((i: string) => !i.startsWith('priority_'));
      node.setIcon(priority !== null ? [...currentIcons, `priority_${priority}`] : currentIcons);
      this.notifyIfActive(node);
    });
  }

  setNodeProgress(progress: ProgressLevel | null, targetUid?: string) {
    this.withNode(targetUid, (node) => {
      const currentIcons: string[] = (node.getData('icon') || []).filter((i: string) => !i.startsWith('progress_'));
      node.setIcon(progress !== null ? [...currentIcons, `progress_${progress}`] : currentIcons);
      this.notifyIfActive(node);
    });
  }

  toggleNodeCheckbox(targetUid?: string) {
    this.withNode(targetUid, (node) => {
      const icons: string[] = node.getData('icon') || [];
      const currentProgress = icons.find((i: string) => i.startsWith('progress_'));
      const done = currentProgress && currentProgress !== 'progress_0';
      this.setNodeProgress(done ? 0 : 100, node.uid);
    });
  }

  /**
   * Updates start/end dates and optional start/end times on the active node (or `targetUid`).
   * Passing `null` or `""` for a field clears that field; omitting a field leaves it unchanged.
   */
  setNodeDates(
    dates: {
      startDate?: string | null;
      endDate?: string | null;
      startTime?: string | null;
      endTime?: string | null;
    },
    targetUid?: string
  ) {
    const patch: Record<string, string | undefined> = {};
    if ('startDate' in dates) patch.startDate = dates.startDate || undefined;
    if ('endDate' in dates) patch.endDate = dates.endDate || undefined;
    if ('startTime' in dates) patch.startTime = dates.startTime || undefined;
    if ('endTime' in dates) patch.endTime = dates.endTime || undefined;

    this.withNode(targetUid, (node) => {
      const renderer = this.mindMap?.renderer;
      if (!renderer) return;
      if (typeof renderer.setNodeDataRender === 'function') {
        renderer.setNodeDataRender(node, patch);
      } else {
        this.mindMap?.execCommand('SET_NODE_DATA', node, patch);
        this.mindMap?.render();
      }
      this.notifyIfActive(node);
    });
  }

  /**
   * Assigns or clears Stephen Covey's Four Quadrant attributes (`urgent`, `important`, `quadrant`)
   * on the active node (or `targetUid`).
   */
  setNodeCoveyAttributes(
    update: {
      urgent?: boolean | null;
      important?: boolean | null;
      quadrant?: CoveyQuadrant | null;
    },
    targetUid?: string
  ) {
    this.withNode(targetUid, (node) => {
      const renderer = this.mindMap?.renderer;
      if (!renderer) return;
      const patch = computeCoveyDataPatch(node.nodeData?.data, update);
      if (typeof renderer.setNodeDataRender === 'function') {
        renderer.setNodeDataRender(node, patch);
      } else {
        this.mindMap?.execCommand('SET_NODE_DATA', node, patch);
        this.mindMap?.render();
      }
      this.notifyIfActive(node);
    });
  }

  /** Convenience helper to assign (1..4) or clear (`null`) a topic's Covey Quadrant directly. */
  setNodeQuadrant(quadrant: CoveyQuadrant | null, targetUid?: string) {
    this.setNodeCoveyAttributes({ quadrant }, targetUid);
  }

  setNodeIcons(icons: string[]) {
    const node = this.getActiveNode();
    if (!node) return;
    node.setIcon(icons);
    this.callbacks.onActiveNodeChange?.(this.extractActiveNodeInfo(node));
  }

  // --- Image Attachments & Inline Resizing ---

  setNodeImage(imgData: { url: string; title?: string; width?: number; height?: number } | null) {
    const node = this.getActiveNode();
    if (!node) return;
    if (imgData && imgData.url) {
      this.mindMap?.execCommand('SET_NODE_IMAGE', node, {
        url: imgData.url,
        title: imgData.title || '',
        width: imgData.width || 180,
        height: imgData.height || 120,
        custom: true,
      });
    } else {
      this.mindMap?.execCommand('SET_NODE_IMAGE', node, { url: '' });
    }
    this.callbacks.onActiveNodeChange?.(this.extractActiveNodeInfo(node));
  }

  // --- Mathematical Formulas (KaTeX) ---

  insertFormula(formula: string) {
    const node = this.getActiveNode();
    if (!node) return;
    this.mindMap?.execCommand('INSERT_FORMULA', formula, [node]);
    this.callbacks.onActiveNodeChange?.(this.extractActiveNodeInfo(node));
  }

  /** Applies (or clears when null) a text highlighter tint span to the active node. */
  setNodeHighlightTint(tint: HighlightTint | null) {
    const node = this.getActiveNode();
    if (!node || !this.mindMap) return;
    const currentText = String(node.getData('text') || '');
    const nextHtml = applyTextHighlightTint(currentText, tint);
    this.mindMap.execCommand('SET_NODE_TEXT', node, nextHtml, true);
    this.callbacks.onActiveNodeChange?.(this.extractActiveNodeInfo(node));
  }

  /** Applies (or clears when null) a callout badge tag and matching callout colors to the active node. */
  applyCalloutBadge(calloutType: CalloutType | null) {
    const node = this.getActiveNode();
    if (!node || !this.mindMap) return;
    const existingTags: string[] = (node.getData('tag') || [])
      .map((t: any) => (typeof t === 'string' ? t : t?.text || ''))
      .filter((t: string) => t && !CALLOUT_PRESETS.some((c) => c.type === t.toUpperCase()));

    if (!calloutType) {
      node.setTag(existingTags);
      this.callbacks.onActiveNodeChange?.(this.extractActiveNodeInfo(node));
      return;
    }

    const preset = CALLOUT_PRESETS.find((c) => c.type === calloutType);
    if (!preset) return;
    node.setTag([preset.type, ...existingTags]);
    this.mindMap.execCommand('SET_NODE_STYLES', node, {
      fillColor: preset.nodeFill,
      borderColor: preset.nodeBorder,
      borderWidth: 2,
      color: preset.nodeText,
    });
    this.callbacks.onActiveNodeChange?.(this.extractActiveNodeInfo(node));
  }

  // --- Floating Independent Topics ---

  insertFloatingNode(text: string = 'Floating Idea', pos?: { x: number; y: number }) {
    if (!this.mindMap) return;
    const rootNode = this.mindMap.renderer?.root;
    if (!rootNode) return;

    let x = pos?.x;
    let y = pos?.y;

    if (x === undefined || y === undefined) {
      const rect = rootNode.getRect?.() || { left: 0, top: 0, width: 100, height: 40 };
      x = (rootNode.left || rect.left) + 260;
      y = (rootNode.top || rect.top) - 160;
    }

    // One undoable command (gives undo, data_change and dirty tracking); explicit data, activated on insert
    this.mindMap.execCommand('INSERT_CHILD_NODE', false, [rootNode], {
      text,
      isFloating: true,
      isActive: true,
      customLeft: x,
      customTop: y,
      ...FLOATING_TOPIC_STYLE,
    });
  }

  /** Converts viewport client coordinates to graph (draw-space) coordinates, accounting for pan and zoom. */
  screenToCanvasPos(clientX: number, clientY: number): { x: number; y: number } {
    if (!this.mindMap) return { x: clientX, y: clientY };
    const local = this.mindMap.toPos(clientX, clientY);
    const { x, y, scale } = this.getViewTransform();
    return { x: (local.x - x) / scale, y: (local.y - y) / scale };
  }

  // --- Format Painter (Style Cloner) ---

  startFormatPainter() {
    if (!this.mindMap?.painter) return;
    this.mindMap.painter.startPainter();
  }

  endFormatPainter() {
    if (!this.mindMap?.painter) return;
    this.mindMap.painter.endPainter();
    this.callbacks.onFormatPainterChange?.(false);
  }

  isFormatPainterActive(): boolean {
    return !!this.mindMap?.painter?.isInPainter;
  }

  // --- Presentation / Pitch Mode ---

  enterPresentationMode() {
    if (!this.mindMap?.demonstrate) return;
    this.mindMap.demonstrate.enter();
    this.callbacks.onPresentationModeChange?.(true);
  }

  exitPresentationMode() {
    if (!this.mindMap?.demonstrate) return;
    this.mindMap.demonstrate.exit();
    this.callbacks.onPresentationModeChange?.(false);
  }

  isPresentationMode(): boolean {
    return !!this.mindMap?.demonstrate?.isInDemonstrate;
  }

  // --- Mini-Map Navigator ---

  calculateMiniMap(boxWidth: number, boxHeight: number) {
    if (!this.mindMap?.miniMap) return null;
    return this.mindMap.miniMap.calculationMiniMap(boxWidth, boxHeight);
  }

  miniMapMouseDown(e: any) {
    this.mindMap?.miniMap?.onViewBoxMousedown?.(e);
  }

  miniMapMouseMove(e: any) {
    this.mindMap?.miniMap?.onViewBoxMousemove?.(e);
  }

  miniMapMouseUp(e: any) {
    this.mindMap?.miniMap?.onMouseup?.(e);
  }

  // --- Canvas Navigation & Ergonomics ---

  panBy(dx: number, dy: number) {
    if (!this.mindMap?.view) return;
    const currentX = this.mindMap.view.x;
    const currentY = this.mindMap.view.y;
    this.mindMap.view.translateXTo(currentX + dx);
    this.mindMap.view.translateYTo(currentY + dy);
  }

  getViewTransform(): { x: number; y: number; scale: number } {
    return {
      x: this.mindMap?.view?.x || 0,
      y: this.mindMap?.view?.y || 0,
      scale: this.mindMap?.view?.scale || 1,
    };
  }

  resetLayout() {
    this.mindMap?.execCommand('RESET_LAYOUT');
  }

  /**
   * Numbers (or un-numbers) topics as 1, 1.1, 1.2, 2 ... The prefix applied to each topic is
   * remembered by uid, so turning numbering off or renumbering removes exactly what we added and
   * never touches text that merely looks like a number ("2024 roadmap", "A plan").
   */
  toggleAutoNumbering(enable?: boolean) {
    const data = this.getTreeData();
    if (!data) return;

    const targetState = enable !== undefined ? enable : !this.isAutoNumbering;
    this.isAutoNumbering = targetState;
    this.numberPrefixes = applyNumbering(data, targetState, this.numberPrefixes);
    this.setData(data);
  }

  // --- Layout & Theme ---

  setLayout(layout: LayoutType) {
    this.currentLayout = layout;
    this.mindMap?.setLayout(layout);
    this.callbacks.onDataChange?.(this.getTreeData());
  }

  getLayout(): LayoutType {
    return this.currentLayout;
  }

  setThemePreset(themeId: string) {
    const preset = THEME_PRESETS.find((t) => t.id === themeId);
    if (!preset || !this.mindMap) return;
    this.currentThemeId = themeId;
    this.mindMap.setThemeConfig({ ...preset.config });
    this.callbacks.onDataChange?.(this.getTreeData());
  }

  getThemeId(): string {
    return this.currentThemeId;
  }

  setBranchLineStyle(style: BranchLineStyle) {
    if (!this.mindMap) return;
    // setThemeConfig replaces the whole config, so merge into the current one
    this.mindMap.setThemeConfig({ ...this.mindMap.getCustomThemeConfig(), lineStyle: style });
    this.callbacks.onDataChange?.(this.getTreeData());
  }

  getBranchLineStyle(): BranchLineStyle {
    return (this.mindMap?.getCustomThemeConfig()?.lineStyle as BranchLineStyle) || 'curve';
  }

  toggleRainbowLines(enable?: boolean) {
    const next = enable !== undefined ? enable : !this.rainbowLinesEnabled;
    this.rainbowLinesEnabled = next;
    const mm = this.mindMap;
    if (!mm?.rainbowLines) return;
    // The plugin reads opt.rainbowLinesConfig (not the theme config); an empty colour list uses its defaults
    mm.opt.rainbowLinesConfig = { open: next, colorsList: [] };
    mm.rainbowLines.updateRainLinesConfig({ open: next });
    this.callbacks.onDataChange?.(this.getTreeData());
  }

  isRainbowLinesEnabled(): boolean {
    return this.rainbowLinesEnabled;
  }

  // --- Search & Replace ---

  search(query: string) {
    const s = this.mindMap?.search;
    if (!s) return;
    if (!query) {
      s.endSearch();
      return;
    }
    s.search(query);
  }

  searchNext() {
    const s = this.mindMap?.search;
    if (!s || !s.isSearching) return;
    s.searchNext(() => {});
    s.emitEvent?.();
  }

  searchPrev() {
    const s = this.mindMap?.search;
    if (!s || !s.isSearching || !s.matchNodeList?.length) return;
    const total = s.matchNodeList.length;
    const prevIdx = (s.currentIndex - 1 + total) % total;
    s.jump(prevIdx);
    s.emitEvent?.();
  }

  replaceCurrent(replacement: string) {
    const s = this.mindMap?.search;
    if (!s || !s.isSearching) return;
    s.replace(replacement, true);
  }

  replaceAll(replacement: string) {
    const s = this.mindMap?.search;
    if (!s || !s.isSearching) return;
    s.replaceAll(replacement);
  }

  endSearch() {
    this.mindMap?.search?.endSearch();
  }

  onSearchInfoChange(cb: (info: { currentIndex: number; total: number }) => void): () => void {
    const mm = this.mindMap;
    if (!mm) return () => {};
    mm.on('search_info_change', cb);
    return () => mm.off('search_info_change', cb);
  }

  // --- View & Navigation ---

  zoomIn() {
    this.mindMap?.view.enlarge();
  }

  zoomOut() {
    this.mindMap?.view.narrow();
  }

  setScale(percent: number) {
    this.mindMap?.view.setScale(percent / 100);
  }

  /** Sets canvas zoom scale (e.g. 1.0 = 100%) anchored around viewport client coordinates. */
  setZoomAt(scale: number, clientX?: number, clientY?: number) {
    const mm = this.mindMap;
    if (!mm?.view) return;
    const minScale = (mm.opt.minZoomRatio ?? 20) / 100;
    const maxScale = (mm.opt.maxZoomRatio ?? 400) / 100;
    const clamped = Math.min(maxScale, Math.max(minScale, scale));
    if (clientX !== undefined && clientY !== undefined) {
      const { x: cx, y: cy } = mm.toPos(clientX, clientY);
      mm.view.setScale(clamped, cx, cy);
    } else {
      mm.view.setScale(clamped);
    }
  }

  /** Zooms the canvas smoothly in response to a trackpad pinch wheel delta. */
  zoomByWheelDelta(deltaY: number, clientX?: number, clientY?: number) {
    const mm = this.mindMap;
    if (!mm?.view || deltaY === 0) return;
    const currentScale = mm.view.scale || 1;
    const factor = Math.exp(-deltaY * 0.01);
    this.setZoomAt(currentScale * factor, clientX, clientY);
  }

  fitView() {
    this.mindMap?.view.fit();
  }

  resetView() {
    this.mindMap?.view.reset();
  }

  // --- History (Undo / Redo) ---

  undo() {
    this.mindMap?.execCommand('BACK');
  }

  redo() {
    this.mindMap?.execCommand('FORWARD');
  }

  // --- Data & Import/Export ---

  /** Full document: {layout, root, theme, view}. Use for saving .zenmind files. */
  getData(): any {
    const data: any = this.mindMap?.getData(true) || null;
    if (data && this.rainbowLinesEnabled) {
      data.rainbowLines = true;
    }
    return data;
  }

  /** Just the node tree (root node with children). Use for exports and content comparison. */
  getTreeData(): any {
    return this.mindMap?.getData(false) || null;
  }

  /** Stable string of the map content (including layout and theme) for dirty checks (see `contentSignature`). */
  getContentSignature(): string {
    return contentSignature({
      root: this.getTreeData(),
      layout: this.currentLayout,
      themeConfig: this.mindMap?.getCustomThemeConfig?.(),
      rainbowLines: this.rainbowLinesEnabled,
    });
  }

  setData(data: any) {
    if (!this.mindMap) return;
    const clean = sanitizeMapData(data);
    if (clean && typeof clean === 'object' && clean.root && typeof clean.root === 'object') {
      if (clean.layout) this.currentLayout = clean.layout;
      this.mindMap.setFullData(clean);
    } else {
      this.mindMap.setData(clean);
    }
    this.later(() => this.fitView(), 100);
  }

  /**
   * Export the map and save it: native save dialog on desktop, browser download on web.
   * Resolves with `canceled: true` if the user dismisses the dialog; throws on failure.
   */
  async export(
    format: 'png' | 'svg' | 'pdf' | 'json' | 'md' | 'xmind' | 'opml' | 'mm' | 'zenmind',
    filename: string = 'mind-map',
    transparent: boolean = false
  ): Promise<FileSaveResult | undefined> {
    if (!this.mindMap) return;

    const content = await this.renderExport(format, filename, transparent);
    if (!content) {
      // simple-mind-map reports exporter errors via errorHandler and resolves empty
      throw new Error(`Export to ${format} produced no data`);
    }
    return DesktopFileService.saveExport(content, filename, format);
  }

  /** Produce export content without saving: a `data:` URL or plain text. */
  private async renderExport(
    format: 'png' | 'svg' | 'pdf' | 'json' | 'md' | 'xmind' | 'opml' | 'mm' | 'zenmind',
    filename: string,
    transparent: boolean
  ): Promise<string | undefined> {
    switch (format) {
      case 'png':
      case 'svg':
      case 'pdf':
      case 'json':
      case 'md':
      case 'xmind': {
        // Arguments after the name go to the format's exporter: png/pdf take `transparent`;
        // json takes `withConfig`, false so the file holds just the node tree ("JSON Tree").
        const extra = format === 'png' || format === 'pdf' ? [transparent] : format === 'json' ? [false] : [];
        // isDownload = false: return the data instead of clicking a download link,
        // which the desktop webview saves silently to ~/Downloads
        return await this.mindMap?.export(format, false, filename, ...extra);
      }
      case 'opml':
        return MindMapFormatService.exportOpml(this.getTreeData(), filename);
      case 'mm':
        return MindMapFormatService.exportFreeMind(this.getTreeData());
      case 'zenmind':
        return JSON.stringify(
          {
            version: '1.0.0',
            title: filename,
            createdAt: new Date().toISOString(),
            content: this.getData(),
          },
          null,
          2
        );
      default:
        throw new Error(`Unsupported export format: ${format}`);
    }
  }

  setActive(active: boolean) {
    this.active = active;
  }

  resize() {
    this.mindMap?.resize();
  }

  /** setTimeout that is cancelled on destroy(), so a closed tab's engine never runs late callbacks. */
  private later(fn: () => void, ms: number) {
    const id = setTimeout(() => {
      this.timers.delete(id);
      fn();
    }, ms);
    this.timers.add(id);
  }

  /** Subscribes to anything that changes what the minimap shows. Returns an unsubscribe function. */
  onMapChange(cb: () => void): () => void {
    const mm = this.mindMap;
    if (!mm) return () => {};
    const events =['view_data_change', 'node_tree_render_end', 'data_change'];
    events.forEach((e) => mm.on(e, cb));
    return () => events.forEach((e) => mm.off(e, cb));
  }

  /** Spatial keyboard navigation ('Left' | 'Up' | 'Right' | 'Down'). */
  navigateByDirection(dir: 'Left' | 'Up' | 'Right' | 'Down') {
    this.mindMap?.keyboardNavigation?.onKeyup(dir);
  }

  /** Returns true when the in-canvas rich text editor is open. */
  isEditingText(): boolean {
    return Boolean(this.mindMap?.renderer.textEdit?.isShowTextEdit?.());
  }

  /** Opens the in-place text editor for the active node (or selects root first if none active). */
  editActiveNode() {
    const mm = this.mindMap;
    if (!mm) return;
    let active = this.getActiveNode();
    if (!active && mm.renderer?.root) {
      mm.execCommand('GO_TARGET_NODE', mm.renderer.root);
      active = mm.renderer.root;
    }
    if (active && mm.renderer?.textEdit?.show) {
      mm.renderer.textEdit.show({ node: active });
    }
  }

  destroy() {
    this.timers.forEach(clearTimeout);
    this.timers.clear();
    if (this.mindMap) {
      this.mindMap.destroy();
      this.mindMap = null;
    }
  }
}
