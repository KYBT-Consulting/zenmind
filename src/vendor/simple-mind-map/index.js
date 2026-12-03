import View from './src/core/view/View'
import Event from './src/core/event/Event'
import Render from './src/core/render/Render'
import merge from 'deepmerge'
import theme from './src/theme'
import Style from './src/core/render/node/Style'
import KeyCommand from './src/core/command/KeyCommand'
import Command from './src/core/command/Command'
import BatchExecution from './src/utils/BatchExecution'
import {
  layoutValueList,
  CONSTANTS,
  ERROR_TYPES,
  cssContent,
  nodeDataNoStylePropList
} from './src/constants/constant'
import { SVG, G, Rect } from '@svgdotjs/svg.js'
import {
  simpleDeepClone,
  getObjectChangedProps,
  isUndef,
  handleGetSvgDataExtraContent,
  getNodeTreeBoundingRect,
  mergeTheme,
  createUidForAppointNodes
} from './src/utils'
import defaultTheme, {
  checkIsNodeSizeIndependenceConfig
} from './src/theme/default'
import { defaultOpt } from './src/constants/defaultOptions'

//  Mind map
class MindMap {
  //  Constructor
  /**
   *
   * @param {defaultOpt} opt
   */
  constructor(opt = {}) {
    MindMap.instanceCount++
    // The container element is excluded from deep merge to avoid stack overflow from circular DOM references
    const el = opt.el || defaultOpt.el
    const cleanOpt = { ...opt }
    delete cleanOpt.el
    const cleanDefaultOpt = { ...defaultOpt }
    delete cleanDefaultOpt.el
    // Merge options
    this.opt = this.handleOpt({ ...merge(cleanDefaultOpt, cleanOpt), el })
    // Preprocess node data
    this.opt.data = this.handleData(this.opt.data)

    // Container element
    this.el = this.opt.el
    if (!this.el) throw new Error('Missing container element el')

    // Get container size and position info
    this.getElRectInfo()

    // Initial canvas size
    this.initWidth = this.width
    this.initHeight = this.height

    // Required CSS styles
    this.cssEl = null
    this.cssTextMap = {} // These styles are added to the page dynamically on instantiation, and also added to the SVG source when exporting as SVG

    // Node prefix/suffix content list
    /*
      {
        name: '',// A unique type identifier
        // Create the node's display content: node element, width and height
        createContent: (node) => {
          return {
            node: null,
            width: 0,
            height: 0
          }
        },
        // Create the data saved into the node instance's opt object
        createNodeData: () => {},
        // Update the node instance's opt data; returns whether the data changed
        updateNodeData: () => {},
      }
    */
    this.nodeInnerPrefixList = []
    this.nodeInnerPostfixList = []

    // Class names of editing elements; shortcut handling checks whether the event target is body or an element in this list, and only responds if so
    // This check can be overridden with the customCheckEnableShortcut option
    this.editNodeClassList = []

    // List of extended node shapes
    /*
      {
        createShape: (node) => {
          return path
        },
        getPadding: ({ node, width, height, paddingX, paddingY }) => {
          return {
            paddingX: 0,
            paddingY: 0
          }  
        }
      }
    */
    this.extendShapeList = []

    // Canvas
    this.initContainer()

    // Initialize theme
    this.initTheme()

    // Initialize cached data
    this.initCache()

    // Register plugins
    MindMap.pluginList
      .filter(plugin => {
        return plugin.preload
      })
      .forEach(plugin => {
        this.initPlugin(plugin)
      })

    // Event class
    this.event = new Event({
      mindMap: this
    })

    // Key class
    this.keyCommand = new KeyCommand({
      mindMap: this
    })

    // Command class
    this.command = new Command({
      mindMap: this
    })

    // Render class
    this.renderer = new Render({
      mindMap: this
    })

    // View operations class
    this.view = new View({
      mindMap: this
    })

    // Batch execution class
    this.batchExecution = new BatchExecution()

    // Register plugins
    MindMap.pluginList
      .filter(plugin => {
        return !plugin.preload
      })
      .forEach(plugin => {
        this.initPlugin(plugin)
      })

    // Add required CSS styles
    this.addCss()

    // Initial render
    this.render(this.opt.fit ? () => this.view.fit() : () => {})

    // Push the initial data onto the history stack
    if (this.opt.addHistoryOnInit && this.opt.data) {
      this.command.addHistory()
    }
  }

  //  Process config options
  handleOpt(opt) {
    // Check layout config
    if (!layoutValueList.includes(opt.layout)) {
      opt.layout = CONSTANTS.LAYOUT.LOGICAL_STRUCTURE
    }
    // Check theme config
    opt.theme = opt.theme && theme[opt.theme] ? opt.theme : 'default'
    return opt
  }

  // Preprocess node data
  handleData(data) {
    if (isUndef(data) || Object.keys(data).length <= 0) return null
    data = simpleDeepClone(data || {})
    // The root node cannot be collapsed
    if (data.data && !data.data.expand) {
      data.data.expand = true
    }
    // Add a uid to nodes that lack one
    createUidForAppointNodes([data], false, null, true)
    return data
  }

  // Create container elements
  initContainer() {
    const { associativeLineIsAlwaysAboveNode } = this.opt
    // Add a class name to the container element
    this.el.classList.add('smm-mind-map-container')
    // Container for node associative lines
    const createAssociativeLineDraw = () => {
      this.associativeLineDraw = this.draw.group()
      this.associativeLineDraw.addClass('smm-associative-line-container')
    }
    // Canvas
    this.svg = SVG().addTo(this.el).size(this.width, this.height)

    // Container
    this.draw = this.svg.group()
    this.draw.addClass('smm-container')
    // Container for node connecting lines
    this.lineDraw = this.draw.group()
    this.lineDraw.addClass('smm-line-container')
    // Below nodes by default
    if (!associativeLineIsAlwaysAboveNode) {
      createAssociativeLineDraw()
    }
    // Node container
    this.nodeDraw = this.draw.group()
    this.nodeDraw.addClass('smm-node-container')
    // Associative lines always stay above nodes
    if (associativeLineIsAlwaysAboveNode) {
      createAssociativeLineDraw()
    }
    // Container for other content
    this.otherDraw = this.draw.group()
    this.otherDraw.addClass('smm-other-container')
  }

  // Clear all containers
  clearDraw() {
    this.lineDraw.clear()
    this.associativeLineDraw.clear()
    this.nodeDraw.clear()
    this.otherDraw.clear()
  }

  // Append required CSS styles
  // These styles are added to the page dynamically on instantiation, and also added to the SVG source when exporting as SVG
  appendCss(key, str) {
    this.cssTextMap[key] = str
    this.removeCss()
    this.addCss()
  }

  // Remove appended CSS styles
  removeAppendCss(key) {
    if (this.cssTextMap[key]) {
      delete this.cssTextMap[key]
      this.removeCss()
      this.addCss()
    }
  }

  // Build required CSS styles
  joinCss() {
    return (
      cssContent +
      Object.keys(this.cssTextMap)
        .map(key => {
          return this.cssTextMap[key]
        })
        .join('\n')
    )
  }

  // Add required CSS styles to the page
  addCss() {
    this.cssEl = document.createElement('style')
    this.cssEl.type = 'text/css'
    this.cssEl.innerHTML = this.joinCss()
    document.head.appendChild(this.cssEl)
  }

  // Remove CSS
  removeCss() {
    if (this.cssEl) document.head.removeChild(this.cssEl)
  }

  // Check whether an editing element class name exists; returns its index
  checkEditNodeClassIndex(className) {
    return this.editNodeClassList.findIndex(item => {
      return item === className
    })
  }

  // Add an editing element class name
  addEditNodeClass(className) {
    const index = this.checkEditNodeClassIndex(className)
    if (index === -1) {
      this.editNodeClassList.push(className)
    }
  }

  // Remove an editing element class name
  deleteEditNodeClass(className) {
    const index = this.checkEditNodeClassIndex(className)
    if (index !== -1) {
      this.editNodeClassList.splice(index, 1)
    }
  }

  //  Render, partial render
  render(callback, source = '') {
    this.initTheme()
    this.renderer.render(callback, source)
  }

  //  Re-render
  reRender(callback, source = '') {
    this.renderer.reRender = true // Mark for re-render
    this.renderer.clearCache() // Clear the node cache pool
    this.clearDraw() // Clear the canvas
    this.render(callback, source)
  }

  // Get or update container size and position info
  getElRectInfo() {
    this.elRect = this.el.getBoundingClientRect()
    this.width = this.elRect.width
    this.height = this.elRect.height
    if (this.width <= 0 || this.height <= 0)
      throw new Error('Container element el must have non-zero width and height')
  }

  //  Container size changed; adjust size
  resize() {
    const oldWidth = this.width
    const oldHeight = this.height
    this.getElRectInfo()
    this.svg.size(this.width, this.height)
    if (oldWidth !== this.width || oldHeight !== this.height) {
      // If the canvas width or height changed, trigger a render
      if (this.demonstrate) {
        // If the Demonstrate plugin exists and a presentation is running, skip re-rendering to avoid conflicts
        if (!this.demonstrate.isInDemonstrate) {
          this.render()
        }
      } else {
        this.render()
      }
    }
    this.emit('resize')
  }

  //  Listen to an event
  on(event, fn) {
    this.event.on(event, fn)
  }

  //  Emit an event
  emit(event, ...args) {
    this.event.emit(event, ...args)
  }

  //  Unbind an event
  off(event, fn) {
    this.event.off(event, fn)
  }

  // Initialize cached data
  initCache() {
    this.commonCaches = {
      measureCustomNodeContentSizeEl: null,
      measureRichtextNodeTextSizeEl: null
    }
  }

  //  Set theme
  initTheme() {
    // Merge theme config
    this.themeConfig = mergeTheme(
      theme[this.opt.theme] || theme.default,
      this.opt.themeConfig
    )
    // Set background style
    Style.setBackgroundStyle(this.el, this.themeConfig)
  }

  //  Set theme
  setTheme(theme, notRender = false) {
    this.execCommand('CLEAR_ACTIVE_NODE')
    this.opt.theme = theme
    if (!notRender) {
      this.render(null, CONSTANTS.CHANGE_THEME)
    }
    this.emit('view_theme_change', theme)
  }

  //  Get current theme
  getTheme() {
    return this.opt.theme
  }

  //  Set theme config
  setThemeConfig(config, notRender = false) {
    // Compute changed config
    const changedConfig = getObjectChangedProps(this.themeConfig, config)
    this.opt.themeConfig = config
    if (!notRender) {
      // Check whether only theme properties unrelated to node size changed
      const res = checkIsNodeSizeIndependenceConfig(changedConfig)
      this.render(null, res ? '' : CONSTANTS.CHANGE_THEME)
    }
  }

  //  Get custom theme config
  getCustomThemeConfig() {
    return this.opt.themeConfig
  }

  //  Get a theme config value
  getThemeConfig(prop) {
    return prop === undefined ? this.themeConfig : this.themeConfig[prop]
  }

  // Get config
  getConfig(prop) {
    return prop === undefined ? this.opt : this.opt[prop]
  }

  // Update config
  updateConfig(opt = {}) {
    this.emit('before_update_config', this.opt)
    const lastOpt = {
      ...this.opt
    }
    const el = opt.el || this.opt.el || defaultOpt.el
    const cleanOpt = { ...opt }
    delete cleanOpt.el
    const cleanThisOpt = { ...this.opt }
    delete cleanThisOpt.el
    const cleanDefaultOpt = { ...defaultOpt }
    delete cleanDefaultOpt.el
    this.opt = this.handleOpt({
      ...merge.all([cleanDefaultOpt, cleanThisOpt, cleanOpt]),
      el
    })
    this.emit('after_update_config', this.opt, lastOpt)
  }

  //  Get current layout
  getLayout() {
    return this.opt.layout
  }

  //  Set layout
  setLayout(layout, notRender = false) {
    // Check layout config
    if (!layoutValueList.includes(layout)) {
      layout = CONSTANTS.LAYOUT.LOGICAL_STRUCTURE
    }
    this.opt.layout = layout
    this.view.reset()
    this.renderer.setLayout()
    if (!notRender) {
      this.render(null, CONSTANTS.CHANGE_LAYOUT)
    }
    this.emit('layout_change', layout)
  }

  //  Execute command
  execCommand(...args) {
    this.command.exec(...args)
  }

  // Update canvas data; use this when the new data is derived from the current canvas node data via add/delete/update operations
  updateData(data) {
    data = this.handleData(data)
    this.emit('before_update_data', data)
    this.renderer.setData(data)
    this.render()
    this.command.addHistory()
    this.emit('update_data', data)
  }

  //  Dynamically set mind map data (node data only)
  setData(data) {
    data = this.handleData(data)
    this.emit('before_set_data', data)
    this.opt.data = data
    this.execCommand('CLEAR_ACTIVE_NODE')
    this.command.clearHistory()
    this.command.addHistory()
    this.renderer.setData(data)
    this.reRender()
    this.emit('set_data', data)
  }

  //  Dynamically set mind map data, including node data, layout, theme and view
  setFullData(data) {
    if (data.root) {
      this.setData(data.root)
    }
    if (data.layout) {
      this.setLayout(data.layout)
    }
    if (data.theme) {
      if (data.theme.template) {
        this.setTheme(data.theme.template)
      }
      if (data.theme.config) {
        this.setThemeConfig(data.theme.config)
      }
    }
    if (data.view) {
      this.view.setTransformData(data.view)
    }
  }

  //  Get mind map data: node tree, theme, layout, etc.
  getData(withConfig) {
    let nodeData = this.command.getCopyData()
    let data = {}
    if (withConfig) {
      data = {
        layout: this.getLayout(),
        root: nodeData,
        theme: {
          template: this.getTheme(),
          config: this.getCustomThemeConfig()
        },
        view: this.view.getTransformData()
      }
    } else {
      data = nodeData
    }
    return simpleDeepClone(data)
  }

  //  Export
  async export(...args) {
    try {
      if (!this.doExport) {
        throw new Error('Please register the Export plugin!')
      }
      let result = await this.doExport.export(...args)
      return result
    } catch (error) {
      this.opt.errorHandler(ERROR_TYPES.EXPORT_ERROR, error)
    }
  }

  //  Convert position
  toPos(x, y) {
    return {
      x: x - this.elRect.left,
      y: y - this.elRect.top
    }
  }

  //  Set read-only mode or edit mode
  setMode(mode) {
    if (![CONSTANTS.MODE.READONLY, CONSTANTS.MODE.EDIT].includes(mode)) {
      return
    }
    const isReadonly = mode === CONSTANTS.MODE.READONLY
    if (isReadonly === this.opt.readonly) return
    if (isReadonly) {
      // If currently editing, hide all edit boxes
      if (this.renderer.textEdit.isShowTextEdit()) {
        this.renderer.textEdit.hideEditTextBox()
        this.command.originAddHistory()
      }
      // Deactivate the currently active elements
      this.execCommand('CLEAR_ACTIVE_NODE')
    }
    this.opt.readonly = isReadonly
    // When switching to edit mode, push onto the history stack if it is empty
    if (!isReadonly && this.command.history.length <= 0) {
      this.command.originAddHistory()
    }
    this.emit('mode_change', mode)
  }

  // Get SVG data
  getSvgData({
    paddingX = 0,
    paddingY = 0,
    ignoreWatermark = false,
    addContentToHeader,
    addContentToFooter,
    node
  } = {}) {
    const { watermarkConfig, openPerformance } = this.opt
    // If performance mode is on, render all nodes first
    if (openPerformance) {
      this.renderer.forceLoadNode(node)
    }
    const { cssTextList, header, headerHeight, footer, footerHeight } =
      handleGetSvgDataExtraContent({
        addContentToHeader,
        addContentToFooter
      })
    const svg = this.svg
    const draw = this.draw
    // Save original info
    const origWidth = svg.width()
    const origHeight = svg.height()
    const origTransform = draw.transform()
    const elRect = this.elRect
    // Remove zoom transforms
    draw.scale(1 / origTransform.scaleX, 1 / origTransform.scaleY)
    // Get position and size after transform; essentially a wrapper around getBoundingClientRect
    const rect = draw.rbox()
    // Area to crop
    let clipData = null
    if (node) {
      clipData = getNodeTreeBoundingRect(
        node,
        rect.x,
        rect.y,
        paddingX,
        paddingY
      )
    }
    // Padding
    const fixHeight = 0
    rect.width += paddingX * 2
    rect.height += paddingY * 2 + fixHeight + headerHeight + footerHeight
    draw.translate(paddingX, paddingY)
    // Set the SVG to the actual content size
    svg.size(rect.width, rect.height)
    // Transform the actual content
    draw.translate(-rect.x + elRect.left, -rect.y + elRect.top)
    // Clone the data
    let clone = svg.clone()
    // Whether a watermark exists
    const hasWatermark = this.watermark && this.watermark.hasWatermark()
    if (!ignoreWatermark && hasWatermark) {
      this.watermark.isInExport = true
      // Whether the watermark is only needed on export
      const { onlyExport } = watermarkConfig
      // Whether the watermark needs to be redrawn
      const needReDrawWatermark =
        rect.width > origWidth || rect.height > origHeight
      // If the graphic is larger than the screen and a watermark exists, redraw the watermark, otherwise the overflow area has no watermark
      if (needReDrawWatermark) {
        this.width = rect.width
        this.height = rect.height
        this.watermark.onResize()
        clone = svg.clone()
        this.width = origWidth
        this.height = origHeight
        this.watermark.onResize()
      } else if (onlyExport) {
        // If the watermark is only needed on export, draw it
        this.watermark.onResize()
        clone = svg.clone()
      }
      // If the watermark is only needed on export, clear it
      if (onlyExport) {
        this.watermark.clear()
      }
      this.watermark.isInExport = false
    }
    // Add required styles
    [this.joinCss(), ...cssTextList].forEach(s => {
      clone.add(SVG(`<style>${s}</style>`))
    })
    // Extra content
    if (header && headerHeight > 0) {
      clone.findOne('.smm-container').translate(0, headerHeight)
      header.width(rect.width)
      header.y(paddingY)
      clone.add(header, 0)
    }
    if (footer && footerHeight > 0) {
      footer.width(rect.width)
      footer.y(rect.height - paddingY - footerHeight)
      clone.add(footer)
    }
    // Fix ids of elements defined in defs, because cloning keeps incrementing their ids so they no longer match references in the content
    const defs = svg.find('defs')
    const defs2 = clone.find('defs')
    defs.forEach((def, defIndex) => {
      const def2 = defs2[defIndex]
      if (!def2) return
      const children = def.children()
      const children2 = def2.children()
      for (let i = 0; i < children.length; i++) {
        const child = children[i]
        const child2 = children2[i]
        if (child && child2) {
          child2.attr('id', child.attr('id'))
        }
      }
    })
    // Restore the original size and transform
    svg.size(origWidth, origHeight)
    draw.transform(origTransform)
    return {
      svg: clone, // The overall SVG element of the mind map graphic, including: svg (canvas container) and g (the actual mind map group)
      svgHTML: clone.svg(), // SVG string
      clipData,
      rect: {
        ...rect, // Position and size of the mind map graphic when unscaled
        ratio: rect.width / rect.height // Aspect ratio of the mind map graphic
      },
      origWidth, // Canvas width
      origHeight, // Canvas height
      scaleX: origTransform.scaleX, // Horizontal scale of the mind map graphic
      scaleY: origTransform.scaleY // Vertical scale of the mind map graphic
    }
  }

  // Extend node shapes
  addShape(shape) {
    if (!shape) return
    const exist = this.extendShapeList.find(item => {
      return item.name === shape.name
    })
    if (exist) return
    this.extendShapeList.push(shape)
  }

  // Remove an extended shape
  removeShape(name) {
    const index = this.extendShapeList.findIndex(item => {
      return item.name === name
    })
    if (index !== -1) {
      this.extendShapeList.splice(index, 1)
    }
  }

  // Get some objects from the SVG.js library
  getSvgObjects() {
    return {
      SVG,
      G,
      Rect
    }
  }

  // Add plugin
  addPlugin(plugin, opt) {
    let index = MindMap.hasPlugin(plugin)
    if (index === -1) {
      MindMap.usePlugin(plugin, opt)
    }
    this.initPlugin(plugin)
  }

  // Remove plugin
  removePlugin(plugin) {
    let index = MindMap.hasPlugin(plugin)
    if (index !== -1) {
      MindMap.pluginList.splice(index, 1)
      if (this[plugin.instanceName]) {
        if (this[plugin.instanceName].beforePluginRemove) {
          this[plugin.instanceName].beforePluginRemove()
        }
        delete this[plugin.instanceName]
      }
    }
  }

  // Instantiate plugin
  initPlugin(plugin) {
    if (this[plugin.instanceName]) return
    this[plugin.instanceName] = new plugin({
      mindMap: this,
      pluginOpt: plugin.pluginOpt
    })
  }

  // Destroy
  destroy() {
    this.isDestroyed = true
    if (this.renderer) {
      clearTimeout(this.renderer.renderTimer)
      clearTimeout(this.renderer.emitNodeActiveEventTimer)
    }
    if (this.batchExecution) {
      this.batchExecution.queue = []
      this.batchExecution.has = {}
    }
    this.emit('beforeDestroy')
    // Remove node edit boxes
    this.renderer.textEdit.hideEditTextBox()
    this.renderer.textEdit.removeTextEditEl()
    // Remove plugin
    ;[...MindMap.pluginList].forEach(plugin => {
      if (
        this[plugin.instanceName] &&
        this[plugin.instanceName].beforePluginDestroy
      ) {
        this[plugin.instanceName].beforePluginDestroy()
      }
      this[plugin.instanceName] = null
    })
    // Unbind events
    this.event.unbind()
    // Remove the canvas node
    this.svg.remove()
    // Remove the background style set on the container element
    Style.removeBackgroundStyle(this.el)
    // Remove the class name added to the container element
    this.el.classList.remove('smm-mind-map-container')
    this.el.innerHTML = ''
    this.el = null
    this.removeCss()
    MindMap.instanceCount--
  }
}

// Extend the list of non-style fields in node data
// Internally, any field not in this list is treated as a style field
/*
For example, given node data:

{
  data: {
    text: '',
    note: '',
    color: ''
  },
  children: []
}

The color field is not in nodeDataNoStylePropList, so it is a style and is used by some internal methods. If you add custom node data that does not start with `_`, extend the list with this method
*/
let _extendNodeDataNoStylePropList = []
MindMap.extendNodeDataNoStylePropList = (list = []) => {
  _extendNodeDataNoStylePropList.push(...list)
  nodeDataNoStylePropList.push(...list)
}
MindMap.resetNodeDataNoStylePropList = () => {
  _extendNodeDataNoStylePropList.forEach(item => {
    const index = nodeDataNoStylePropList.findIndex(item2 => {
      return item2 === item
    })
    if (index !== -1) {
      nodeDataNoStylePropList.splice(index, 1)
    }
  })
  _extendNodeDataNoStylePropList = []
}

// Plugin list
MindMap.pluginList = []
MindMap.usePlugin = (plugin, opt = {}) => {
  if (MindMap.hasPlugin(plugin) !== -1) return MindMap
  plugin.pluginOpt = opt
  MindMap.pluginList.push(plugin)
  return MindMap
}
MindMap.hasPlugin = plugin => {
  return MindMap.pluginList.findIndex(item => {
    return item === plugin
  })
}
MindMap.instanceCount = 0

// Define a new theme
MindMap.defineTheme = (name, config = {}) => {
  if (theme[name]) {
    return new Error('A theme with this name already exists')
  }
  theme[name] = mergeTheme(defaultTheme, config)
}
// Remove a theme
MindMap.removeTheme = name => {
  if (theme[name]) {
    theme[name] = null
  }
}

export default MindMap
