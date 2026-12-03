import { CONSTANTS } from './constant'

// Default options
export const defaultOpt = {
  // [Basic]
  // Container element; required, must be a DOM element
  el: null,
  // Mind map data to display
  data: null,
  // View data to restore, usually obtained via mindMap.view.getTransformData()
  viewData: null,
  // Whether read-only
  readonly: false,
  // Layout
  layout: CONSTANTS.LAYOUT.LOGICAL_STRUCTURE,
  // For the fishbone layout, this option controls the slant angle
  fishboneDeg: 45,
  // Theme
  theme: 'default', // Built-in themes: default
  // Theme config, merged with the selected theme
  themeConfig: {},
  // Zoom increment ratio
  scaleRatio: 0.2,
  // Pan step ratio; only applies to panning triggered by the mouse wheel and touchpad
  translateRatio: 1,
  // Minimum zoom, as a percentage, at least 0. Only affects view.narrow (Ctrl+- shortcut, mouse wheel and touchpad), not other methods such as view.setScale, so limit those yourself
  minZoomRatio: 20,
  // Maximum zoom, as a percentage; -1 means unlimited, otherwise a number above 0. Only affects view.enlarge
  maxZoomRatio: 400,
  // Custom check for whether a wheel event comes from a touchpad
  // By default it checks whether e.deltaY is below 10, which is clearly inaccurate: it fails when the mouse scrolls very slowly or the touchpad moves very fast. If you have a better approach, please open an issue
  // To decide yourself, pass a function that receives e (the event object) and returns true or false for whether it came from a touchpad
  customCheckIsTouchPad: null,
  // Whether mouse zoom centers on the mouse position; otherwise on the canvas center
  mouseScaleCenterUseMousePosition: true,
  // Maximum number of tags to display
  maxTag: 5,
  // Expand/collapse button size
  expandBtnSize: 20,
  // Spacing between image and text in a node
  imgTextMargin: 5,
  // Spacing between text items in a node, e.g. between icon and text
  textContentMargin: 2,
  // Custom display of node note content
  customNoteContentShow: null,
  /*
          {
              show(){},
              hide(){}
          }
      */
  // Text wraps automatically at this width
  textAutoWrapWidth: 500,
  // Custom mouse wheel handler
  // Pass a function; the callback receives the event object
  customHandleMousewheel: null,
  // Mouse wheel behavior; ignored if customHandleMousewheel is a custom function
  mousewheelAction: CONSTANTS.MOUSE_WHEEL_ACTION.MOVE, // zoom (zoom in/out), move (move up/down)
  // When mousewheelAction is move, this sets how far the view moves per wheel step, in px
  mousewheelMoveStep: 100,
  // When mousewheelAction is zoom, or Ctrl is held, scrolling forward zooms out and backward zooms in by default; set this to true to reverse that
  mousewheelZoomActionReverse: true,
  // Default text for inserted second-level nodes
  defaultInsertSecondLevelNodeText: 'Main Topic',
  // Default text for inserted nodes below the second level
  defaultInsertBelowSecondLevelNodeText: 'Subtopic',
  // Expand/collapse button color
  expandBtnStyle: {
    color: '#808080',
    fill: '#fff',
    fontSize: 13,
    strokeColor: '#333333'
  },
  // Custom expand/collapse button icons
  expandBtnIcon: {
    open: '', // SVG string
    close: ''
  },
  // Format the collapsed node count
  expandBtnNumHandler: null,
  // Whether to show the collapse button with a count
  isShowExpandNum: true,
  // Whether shortcuts respond only while the mouse is inside the canvas
  enableShortcutOnlyWhenMouseInSvg: true,
  // Custom check for whether to respond to shortcut events; takes priority over enableShortcutOnlyWhenMouseInSvg
  // Pass a function that receives the event object e and returns true or false; true allows the shortcut. By default the library responds when the event target is body or a text edit box (plain text, rich text or associative line text edit box), and ignores others
  customCheckEnableShortcut: null,
  // Initial root node position
  initRootNodePosition: null,
  // z-index of the node text edit box
  nodeTextEditZIndex: 3000,
  // z-index of the node note popover
  nodeNoteTooltipZIndex: 3000,
  // Whether clicking outside the canvas ends node text editing
  isEndNodeTextEditOnClickOuter: true,
  // Maximum number of history entries
  maxHistoryCount: 500,
  // Whether to always show node expand/collapse buttons; by default they show only on hover and when active
  alwaysShowExpandBtn: false,
  // Hide expand/collapse buttons; takes priority over alwaysShowExpandBtn
  notShowExpandBtn: false,
  // Extend the icons that can be inserted into nodes
  iconList: [
    // {
    //   name: '',// Group name
    //   type: '',// Group value
    //   list: [// Icons in the group
    //     {
    //       name: '',// Icon name
    //       icon:''// Icon; an SVG or an image
    //     }
    //   ]
    // }
  ],
  // Maximum number of cached nodes
  maxNodeCacheCount: 1000,
  // Padding when fitting the mind map to the canvas
  fitPadding: 50,
  // Whether to enable Ctrl-click multi-select of nodes
  enableCtrlKeyNodeSelection: true,
  // Left button multi-selects nodes, right button drags the canvas
  useLeftKeySelectionRightKeyDrag: false,
  // Callback before a node enters edit mode; returning anything other than true cancels editing. May return a value or a Promise; receives the node instance
  beforeTextEdit: null,
  // Whether to enable custom node content
  isUseCustomNodeContent: false,
  // Custom method that returns node content
  customCreateNodeContent: null,
  // Where some internal elements (node text edit element, node note element, associative line text edit element, node image resize buttons) are appended; defaults to document.body
  customInnerElsAppendTo: null,
  // Whether pressing a letter, digit or CJK key while a node is active automatically enters text edit mode
  // With this enabled, bind a keydown handler to your own inputs and stop propagation
  enableAutoEnterTextEditWhenKeydown: false,
  // Applies when enableAutoEnterTextEditWhenKeydown is on: whether entering text edit via a keypress clears the existing text
  autoEmptyTextWhenKeydownEnterEdit: false,
  // Custom handling of clipboard text. On Ctrl+V, text and images are read from the user's clipboard; by default only plain text and simple-mind-map node data are recognized. To handle data from other mind map apps, pass a function that receives the clipboard text and returns processed data, of one of two types:
  /*
    1. Return plain text, which creates a child node with that text

    2. Return a node object in this format:
      {
        // Marks the data as simple-mind-map format
        simpleMindMap: true,
        // Node data, in simple-mind-map node data format
        data: {
          data: {
            text: ''
          },
          children: []
        }
      }
  */
  // If your handling is asynchronous, you can also return a promise
  customHandleClipboardText: null,
  // Disable mouse wheel zoom; zooming via the API still works
  disableMouseWheelZoom: false,
  // Error handler
  errorHandler: (code, error) => {
    console.error(code, error)
  },
  // Whether double-clicking returns to the root node, i.e. centers the root node
  enableDblclickBackToRootNode: false,
  // Color of the rectangle shown on node hover and when active
  hoverRectColor: 'rgb(94, 200, 248)',
  // Distance between the hover/active rectangle and the node content
  hoverRectPadding: 2,
  // Whether double-clicking a node to edit its text selects the text; by default text is selected only for newly created nodes
  selectTextOnEnterEditText: false,
  // Activate an adjacent node after deleting a node
  deleteNodeActive: true,
  // Whether to fit the view on first load
  fit: false,
  // Custom tag colors
  // {pass: 'green, unpass: 'red'}
  tagsColorMap: {},
  // Node collaboration style config
  cooperateStyle: {
    avatarSize: 22, // Avatar size
    fontSize: 12 // Font size for text avatars
  },
  // During collaborative editing, a node cannot be selected by several people at once
  onlyOneEnableActiveNodeOnCooperate: false,
  // Default text for inserted summaries
  defaultGeneralizationText: 'Summary',
  // When creating nodes by pasting text, whether to split on line breaks: if there are line breaks, one node is created per line, otherwise a single node
  // May be a function returning a promise; resolve splits on line breaks, reject ignores them
  handleIsSplitByWrapOnPasteCreateNewNode: null,
  // Minimum interval between history entries, to avoid recording needless intermediate states; unit: ms
  addHistoryTime: 100,
  // Whether to disable dragging the canvas
  isDisableDrag: false,
  // Behavior when creating new nodes
  /*
    DEFAULT  : Activate the new node and enter edit mode. If several nodes are created at once, they are only activated, not edited
    NOT_ACTIVE  : Do not activate the new node
    ACTIVE_ONLY  : Only activate the new node, do not enter edit mode
  */
  createNewNodeBehavior: CONSTANTS.CREATE_NEW_NODE_BEHAVIOR.DEFAULT,
  // Default image shown when a node image fails to load
  defaultNodeImage: '',
  // Whether to keep the mind map within the canvas
  // E.g. when dragging right, once the leftmost edge of the mind map reaches the canvas center it cannot be dragged further right; likewise for other directions
  isLimitMindMapInCanvas: false,
  // Handler for pasting clipboard images onto a node; by default converts to a data: URL inserted into the node. Use this to upload the image to a server and store its URL instead
  // Pass an async function that receives the image as a Blob and returns this structure:
  /*
    {
      url,    // Image URL
      size: {
        width,  // Image width
        height  // Image height
      }
    }
  */
  handleNodePasteImg: null,
  // Custom methods for creating node shapes; pass functions that each take one argument
  // Called for rectangle, rounded rectangle, ellipse, circle and similar shapes
  // Receives an SVG path string and returns an SVG node
  customCreateNodePath: null,
  // Called for diamond, parallelogram, octagonal rectangle, outer-triangle rectangle, inner-triangle rectangle and similar shapes
  // Receives an array of points and returns an SVG node
  customCreateNodePolygon: null,
  // Custom method for transforming node connecting line paths
  // Receives an SVG path string and returns the transformed SVG path string
  customTransformNodeLinePath: null,
  // Lifecycle hook before a shortcut runs; return true to prevent it
  // Receives two arguments: key (the shortcut) and activeNodeList (currently active nodes)
  beforeShortcutRun: null,
  // Whether to reset zoom to 100% when moving a node to the canvas center, returning to the root node, etc.
  // This affects render.moveNodeToCenter, which also has a second resetScale parameter; if resetScale is not passed, resetScaleOnMoveNodeToCenter is used, otherwise resetScale
  resetScaleOnMoveNodeToCenter: false,
  // Add extra node prefix content, i.e. content before the text on the same line, excluding the node image. If numbering or task checkboxes exist, this content comes after them
  createNodePrefixContent: null,
  // Add extra node suffix content, i.e. content after the text on the same line, excluding the node image
  createNodePostfixContent: null,
  // Disable pasting data from the user's clipboard and writing copied data to the user's clipboard
  disabledClipboard: false,
  // Custom hyperlink navigation
  // If not set, hyperlinks open in a new window. Pass a function that receives link (the URL) and node (the owning node instance); passing a function prevents the default navigation
  customHyperlinkJump: null,
  // Whether to enable performance mode. By default all nodes are rendered whether or not they are in the visible canvas area, which gets slow with many nodes (1000+). For large data, enable this to render only nodes in the visible area, which greatly speeds up rendering but brings other issues: 1. unrendered nodes are computed and rendered live while dragging or zooming the canvas, causing some lag; 2. exporting images, SVG or PDF must render all nodes first, so it is slower; 3. other as yet unknown issues
  openPerformance: false,
  // Performance mode config
  performanceConfig: {
    time: 250, // How often to refresh nodes after the view changes, unit: ms,
    padding: 100, // Nodes within this distance outside the canvas edges are still rendered
    removeNodeWhenOutCanvas: true // Remove nodes from the canvas once they leave the visible area
  },
  // If node text is empty, this text is used to measure a height so empty nodes don't collapse
  emptyTextMeasureHeightText: 'Agjy123',
  // Whether to update node size and position live while editing node text; may cause lag with many nodes
  openRealtimeRenderOnNodeTextEdit: false,
  // A mousedown handler is bound to the container element el by default; this option sets whether to prevent its default action
  // Setting this to true causes some problems, e.g. if another input outside the mind map is focused, clicking the canvas won't blur it
  mousedownEventPreventDefault: false,
  // When pasting clipboard data onto the active node, if both text and images are present, paste only the text and ignore the images
  onlyPasteTextWhenHasImgAndText: true,
  // Whether node width can be adjusted by dragging. This actually compresses the width of the node's text content, down to its minimum. If the node has an image, the minimum is the larger of the image width and the minimum text width (currently only available in two cases: 1. rich text mode is on, i.e. the RichText plugin is registered; 2. custom node content)
  enableDragModifyNodeWidth: true,
  // When node width can be adjusted by dragging, the minimum width the node text may be compressed to
  minNodeTextModifyWidth: 20,
  // Same as minNodeTextModifyWidth, for the maximum; -1 means unlimited
  maxNodeTextModifyWidth: -1,
  // Custom node line handler. Pass a function that receives three arguments: node (node instance), line (one of the node's lines, a path object from @svgjs), { width, color, dasharray } where dasharray is the line's dash style (none means solid). Modify the line object to change its style, e.g. to add a flowing effect
  customHandleLine: null,
  // Whether to push history data immediately after instantiation
  // i.e. call mindMap.command.addHistory
  addHistoryOnInit: true,
  // Custom node note icon
  noteIcon: {
    icon: '', // SVG string; unless you are sure you want the SVG's own styles, remove fill and other style attributes
    style: {
      // size: 20,// Icon size; defaults to the theme's iconSize setting
      // color: '',// Icon color; defaults to the node text color
    }
  },
  // Custom node hyperlink icon
  hyperlinkIcon: {
    icon: '', // SVG string; unless you are sure you want the SVG's own styles, remove fill and other style attributes
    style: {
      // size: 20,// Icon size; defaults to the theme's iconSize setting
      // color: '',// Icon color; defaults to the node text color
    }
  },
  // Custom node attachment icon
  attachmentIcon: {
    icon: '', // SVG string; unless you are sure you want the SVG's own styles, remove fill and other style attributes
    style: {
      // size: 20,// Icon size; defaults to the theme's iconSize setting
      // color: '',// Icon color; defaults to the node text color
    }
  },
  // Whether to show the quick create child node button
  isShowCreateChildBtnIcon: true,
  // Custom quick create child node button icon
  quickCreateChildBtnIcon: {
    icon: '', // SVG string; unless you are sure you want the SVG's own styles, remove fill and other style attributes
    style: {
      // Icon size uses the expandBtnSize option
      // color: '',// Icon color; defaults to the color field of the expandBtnStyle option
    }
  },
  // Custom click action for the quick create child node button,
  customQuickCreateChildBtnClick: null,
  // Add custom node content
  // Pass an object in this format:
  /*
    {
      // Return details of the DOM element to add
      create: (node) => { 
        return {
          el, // DOM node
          width: 20, // Width and height
          height: 20
        }
      },
      // Handle the generated @svgdotjs/svg.js ForeignObject node instance, e.g. to set its position within the node
      handle: ({ content, element, node }) => {
        
      }
    }
  */
  addCustomContentToNode: null,
  // Whether node line styles can inherit ancestors' line styles
  enableInheritAncestorLineStyle: true,

  // [Select plugin]
  // Canvas move offset when the mouse reaches the edge during multi-select
  selectTranslateStep: 3,
  // Distance from the edge at which the canvas starts moving during multi-select
  selectTranslateLimit: 20,

  // [Drag plugin]
  // Whether to enable free dragging of nodes
  enableFreeDrag: false,
  // Whether the canvas moves automatically when dragging a node to the canvas edge
  autoMoveWhenMouseInEdgeOnDrag: true,
  // Style of the indicator rectangle that follows the mouse when dragging multiple nodes
  dragMultiNodeRectConfig: {
    width: 40,
    height: 20,
    fill: 'rgb(94, 200, 248)' // Fill color
  },
  // Fill color of the rectangle indicating the new position while dragging a node
  dragPlaceholderRectFill: 'rgb(94, 200, 248)',
  // Style of the line indicating the new position while dragging a node
  dragPlaceholderLineConfig: {
    color: 'rgb(94, 200, 248)',
    width: 2
  },
  // Opacity settings while dragging nodes
  dragOpacityConfig: {
    cloneNodeOpacity: 0.5, // Opacity of the cloned node or rectangle that follows the mouse
    beingDragNodeOpacity: 0.3 // Opacity of the dragged node
  },
  // When dragging a single node, the node is cloned; to modify the clone, provide a handler here that receives the cloned node object
  // Note that the node object is an @svgdotjs/svg.js element object, so see that library's docs to work with it
  handleDragCloneNode: null,
  // Called just before a drag completes, with an object describing the drag: {overlapNodeUid,prevNodeUid,nextNodeUid}. Return true to cancel the drag, in which case node_dragend is not emitted. May be async and return a Promise
  beforeDragEnd: null,
  // Called just before dragging starts, with the list of node instances about to be dragged; return true to cancel the drag
  beforeDragStart: null,

  // [Watermark plugin]
  // Watermark config
  watermarkConfig: {
    onlyExport: false, // Whether to add the watermark only on export
    text: '',
    lineSpacing: 100,
    textSpacing: 100,
    angle: 30,
    textStyle: {
      color: '#999',
      opacity: 0.5,
      fontSize: 14
    },
    belowNode: false
  },

  // [Export plugin]
  // Padding around the graphic when exporting PNG, SVG or PDF (per side)
  exportPaddingX: 10,
  exportPaddingY: 10,
  // Default style overrides for rich text node content (HTML embedded in the SVG) when exporting images and SVG
  // Without these overrides the content gets offset
  resetCss: `
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }
  `,
  // Canvas scale factor when exporting images; the larger of this and window.devicePixelRatio is used
  minExportImgCanvasScale: 2,
  // Add custom content at the top and bottom when exporting PNG, SVG or PDF
  // Pass a function that returns null to add nothing, or returns data like this:
  /*
    {
      el,// Custom DOM node to append; styles may be inline
      cssText,// Optional CSS string, if you'd rather not inline styles
      height: 50// Height of the returned DOM node; required
    }
  */
  addContentToHeader: null,
  addContentToFooter: null,
  // Exporting PNG, SVG or PDF clones the canvas SVG data and exports from the clone. To process the clone (add, replace or modify elements), pass a handler here that receives the SVG element object and returns that same object after processing.
  // Note that the SVG object is an @svgdotjs/svg.js element object, so see that library's docs to work with it
  handleBeingExportSvg: null,
  // Images and PDFs are exported by drawing the SVG onto a canvas, so a very large mind map may exceed the canvas size limit and is then scaled down. This sets that limit: the maximum canvas width and height
  maxCanvasSize: 16384,

  // [AssociativeLine plugin]
  // Default associative line text
  defaultAssociativeLineText: 'Relationship',
  // Whether associative lines always render above nodes
  // false: on top while creating or active, otherwise below nodes
  associativeLineIsAlwaysAboveNode: true,
  // By default the endpoints of a new associative line are computed from the relative positions of the two node centers; set this to fix their positions
  // If neither from nor to is given, both are computed; if only one is given, the other is computed
  associativeLineInitPointsPosition: {
    // Values for from and to: left, top, bottom, right
    from: '', // Endpoint position on the associative line's start node
    to: '' // Endpoint position on the associative line's target node
  },
  // Whether the two endpoints of an associative line can be adjusted
  enableAdjustAssociativeLinePoints: true,
  // Called just before an associative line connection completes; return true to cancel. Receives one argument: node (the target node instance)
  beforeAssociativeLineConnection: null,

  // [TouchEvent plugin]
  // Disable pinch zoom; zooming via the API still works
  // Takes effect only when the TouchEvent plugin is registered
  disableTouchZoom: false,
  // Maximum and minimum allowed zoom, as percentages
  // -1 means unlimited
  minTouchZoomScale: 20,
  maxTouchZoomScale: -1,

  // [Scrollbar plugin]
  // With the Scrollbar plugin registered, whether to keep the mind map within the canvas; isLimitMindMapInCanvas no longer applies
  isLimitMindMapInCanvasWhenHasScrollbar: true,

  // [Search plugin]
  // Whether to search only currently rendered nodes; collapsed nodes are not searched
  isOnlySearchCurrentRenderNodes: false,

  // [Cooperate plugin]
  // Lifecycle hook during collaborative editing, before a node operation is sent to other clients
  // Receives an object as its argument:
  /*
    {
      type: createOrUpdate (node created or updated), delete (node deleted)
      data: 1. when type=createOrUpdate, the created or updated node data about to be synced to other clients, so you can modify it; 2. when type=delete, the deleted node data
    }
  */
  beforeCooperateUpdate: null,

  // [RainbowLines plugin]
  // Rainbow line config; requires the RainbowLines plugin to be registered
  rainbowLinesConfig: {
    open: false, // Whether to enable rainbow lines
    colorsList: [] // Custom rainbow line colors; the default color list is used if not set
    /*
    [
      'rgb(255, 213, 73)',
      'rgb(255, 136, 126)',
      'rgb(107, 225, 141)',
      'rgb(151, 171, 255)',
      'rgb(129, 220, 242)',
      'rgb(255, 163, 125)',
      'rgb(152, 132, 234)'
    ]
    */
  },

  // [Demonstrate plugin]
  // Demonstrate plugin config
  demonstrateConfig: null,

  // [Formula plugin]
  // Whether math formulas can be edited directly in the rich text editor
  enableEditFormulaInRichTextEdit: true,
  // Request path for the katex font files. Fonts are only requested when katex's output config is html. Use mindMap.formula.getKatexConfig() to get the current config
  // The font files are in node_modules: katex/dist/fonts/. Upload them to your server or CDN
  // The final font request path is `${katexFontPath}fonts/KaTeX_AMS-Regular.woff2`; build it yourself to test that it is reachable
  katexFontPath: 'https://unpkg.com/katex@0.16.11/dist/',
  // Custom katex output mode. By default html is used on Chromium below 100, otherwise mathml. For your own rule, pass a function that returns mathml or html
  getKatexOutputType: null,

  // [RichText plugin]
  // Transform rich text content: pass a function that receives the text on entering rich text editing and returns your processed text
  transformRichTextOnEnterEdit: null,
  // Pass a function to run just before rich text editing ends; it receives the richText instance, so you can update the quill document data at this point
  beforeHideRichTextEdit: null,

  // [OuterFrame] plugin
  outerFramePaddingX: 10,
  outerFramePaddingY: 10,
  defaultOuterFrameText: 'Boundary',

  // [Painter] plugin
  // Whether the format painter copies only styles set manually on the node, ignoring styles applied by the theme
  onlyPainterNodeCustomStyles: false,

  // [NodeImgAdjust] plugin
  // Intercept node image deletion: called before the delete button on a node image removes it; return true to cancel
  beforeDeleteNodeImg: null,
  // Size of the delete and resize buttons
  imgResizeBtnSize: 25,
  // Minimum allowed resize dimension; pass a number >= 0
  minImgResizeWidth: 50,
  minImgResizeHeight: 50,
  // Base the maximum resize dimensions on the theme's imgMaxWidth and imgMaxHeight; if false, use the maxImgResizeWidth and maxImgResizeHeight options
  maxImgResizeWidthInheritTheme: false,
  // Maximum allowed resize dimensions, used when maxImgResizeWidthInheritTheme is false; pass Infinity for no limit
  maxImgResizeWidth: Infinity,
  maxImgResizeHeight: Infinity,
  // Custom content for the delete and resize buttons
  // Defaults to built-in icons; pass an SVG string or other HTML string
  // Set the overall size with the minImgResizeWidth and minImgResizeHeight options above
  customDeleteBtnInnerHTML: '',
  customResizeBtnInnerHTML: ''
}
