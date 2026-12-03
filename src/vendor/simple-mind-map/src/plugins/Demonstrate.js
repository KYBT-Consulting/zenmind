import {
  walk,
  getNodeTreeBoundingRect,
  fullscrrenEvent,
  fullScreen,
  exitFullScreen,
  formatGetNodeGeneralization
} from '../utils/index'
import { keyMap } from '../core/command/keyMap'

const defaultConfig = {
  boxShadowColor: 'rgba(0, 0, 0, 0.8)', // Color of the area around the highlight box
  borderRadius: '5px', // Corner radius of the highlight box
  transition: 'all 0.3s ease-out', // Transition of the highlight box animation
  zIndex: 9999, // z-index of the highlight box element
  padding: 20, // Padding of the highlight box
  margin: 50, // Margin of the highlight box
  openBlankMode: true // Whether to enable fill-in-the-blank mode: underlined text is hidden by default and revealed one by one with Enter
}

// Demonstrate plugin
class Demonstrate {
  constructor(opt) {
    this.mindMap = opt.mindMap
    // Whether a presentation is running
    this.isInDemonstrate = false
    // List of presentation steps
    this.stepList = []
    // Current step
    this.currentStepIndex = 0
    // Node instance for the current step
    this.currentStepNode = null
    // Underlined text data of the current step's node
    this.currentUnderlineTextData = null
    // Remaining temporary styles
    this.tmpStyleEl = null
    // Highlight style element
    this.highlightEl = null
    this.transformState = null
    this.renderTree = null
    this.config = Object.assign(
      { ...defaultConfig },
      this.mindMap.opt.demonstrateConfig || {}
    )
    this.needRestorePerformanceMode = false
  }

  // Enter presentation mode
  enter() {
    // Fullscreen
    this.bindFullscreenEvent()
    // If already fullscreen
    if (document.fullscreenElement === this.mindMap.el) {
      this._enter()
    } else {
      // Otherwise request fullscreen
      fullScreen(this.mindMap.el)
    }
  }

  _enter() {
    this.isInDemonstrate = true
    // If performance mode is on, pause it
    this.pausePerformanceMode()
    // Add temporary presentation styles
    this.addTmpStyles()
    // Record the canvas state before presenting
    this.transformState = this.mindMap.view.getTransformData()
    // Record the canvas data before presenting
    this.renderTree = this.mindMap.getData()
    // Pause history collection
    this.mindMap.command.pause()
    // Pause mind map shortcut handling
    this.mindMap.keyCommand.pause()
    // Create highlight element
    this.createHighlightEl()
    // Compute step data
    this.getStepList()
    // Collapse all nodes
    let wait = false
    if (this.mindMap.renderer.isRendering) {
      wait = true
    }
    this.mindMap.execCommand('UNEXPAND_ALL', false)
    const onRenderEnd = () => {
      if (wait) {
        wait = false
        return
      }
      this.mindMap.off('node_tree_render_end', onRenderEnd)
      // Focus the first step
      this.jump(this.currentStepIndex)
      this.bindEvent()
    }
    this.mindMap.on('node_tree_render_end', onRenderEnd)
  }

  // Exit presentation mode
  exit() {
    exitFullScreen(this.mindMap.el)
    this.mindMap.updateData(this.renderTree)
    this.mindMap.view.setTransformData(this.transformState)
    this.renderTree = null
    this.transformState = null
    this.stepList = []
    this.currentStepIndex = 0
    this.currentStepNode = null
    this.currentUnderlineTextData = null
    this.unBindEvent()
    this.removeTmpStyles()
    this.removeHighlightEl()
    this.mindMap.command.recovery()
    this.mindMap.keyCommand.recovery()
    this.restorePerformanceMode()
    this.mindMap.emit('exit_demonstrate')
    this.isInDemonstrate = false
  }

  // Pause performance mode
  pausePerformanceMode() {
    const { openPerformance } = this.mindMap.opt
    if (openPerformance) {
      this.needRestorePerformanceMode = true
      this.mindMap.opt.openPerformance = false
      this.mindMap.renderer.forceLoadNode()
    }
  }

  // Resume performance mode
  restorePerformanceMode() {
    if (!this.needRestorePerformanceMode) return
    this.mindMap.opt.openPerformance = true
    this.mindMap.renderer.forceLoadNode()
  }

  // Add temporary styles
  addTmpStyles() {
    this.tmpStyleEl = document.createElement('style')
    let cssText = `
      /* All canvas elements ignore mouse events */
      .smm-mind-map-container {
        pointer-events: none;
      }
      /* Hyperlink icons respond to mouse events */
      .smm-node a {
        pointer-events: all;
      }
      /* Note icons respond to mouse events */
      .smm-node .smm-node-note {
        pointer-events: all;
      }
    `
    if (this.config.openBlankMode) {
      cssText += `
        /* Hide all underlined text content */
        .smm-richtext-node-wrap u {
          opacity: 0;
        }
      `
    }
    this.tmpStyleEl.innerText = cssText
    document.head.appendChild(this.tmpStyleEl)
  }

  // Remove temporary styles
  removeTmpStyles() {
    if (this.tmpStyleEl) document.head.removeChild(this.tmpStyleEl)
  }

  // Create highlight element
  createHighlightEl() {
    if (!this.highlightEl) {
      // Highlight element
      this.highlightEl = document.createElement('div')
      this.highlightEl.style.cssText = `
            position: absolute;
            box-shadow: 0 0 0 5000px ${this.config.boxShadowColor};
            border-radius: ${this.config.borderRadius};
            transition: ${this.config.transition};
            z-index: ${this.config.zIndex + 1};
            pointer-events: none;
        `
      this.mindMap.el.appendChild(this.highlightEl)
    }
  }

  // Remove highlight element
  removeHighlightEl() {
    if (this.highlightEl) {
      this.mindMap.el.removeChild(this.highlightEl)
      this.highlightEl = null
    }
  }

  // Update the highlight element's position and size
  updateHighlightEl({ left, top, width, height }) {
    const padding = this.config.padding
    if (left) {
      this.highlightEl.style.left = left - padding + 'px'
    }
    if (top) {
      this.highlightEl.style.top = top - padding + 'px'
    }
    if (width) {
      this.highlightEl.style.width = width + padding * 2 + 'px'
    }
    if (height) {
      this.highlightEl.style.height = height + padding * 2 + 'px'
    }
  }

  // Bind events
  bindEvent() {
    this.onKeydown = this.onKeydown.bind(this)
    window.addEventListener('keydown', this.onKeydown)
  }

  // Bind fullscreen events
  bindFullscreenEvent() {
    this.onFullscreenChange = this.onFullscreenChange.bind(this)
    document.addEventListener(fullscrrenEvent, this.onFullscreenChange)
  }

  // Unbind events
  unBindEvent() {
    window.removeEventListener('keydown', this.onKeydown)
    document.removeEventListener(fullscrrenEvent, this.onFullscreenChange)
  }

  // Fullscreen state changed
  onFullscreenChange() {
    if (!document.fullscreenElement) {
      this.exit()
    } else if (document.fullscreenElement === this.mindMap.el) {
      this._enter()
    }
  }

  // Key event
  onKeydown(e) {
    // Previous
    if (e.keyCode === keyMap.Left) {
      this.prev()
    } else if (e.keyCode === keyMap.Right) {
      // Next
      this.next()
    } else if (e.keyCode === keyMap.Esc) {
      // Exit presentation
      this.exit()
    } else if (e.keyCode === keyMap.Enter) {
      // Enter reveals hidden underlined text
      this.showNextUnderlineText()
    }
  }

  // Previous slide
  prev() {
    if (this.currentStepIndex > 0) {
      this.jump(this.currentStepIndex - 1)
    }
  }

  // Next slide
  next() {
    const stepLength = this.stepList.length
    if (this.currentStepIndex < stepLength - 1) {
      this.jump(this.currentStepIndex + 1)
    }
  }

  // Reveal hidden underlined text
  showNextUnderlineText() {
    if (
      !this.config.openBlankMode ||
      !this.currentStepNode ||
      !this.currentUnderlineTextData
    )
      return
    const { index, list, length } = this.currentUnderlineTextData
    if (index >= length) return
    const node = list[index]
    this.currentUnderlineTextData.index++
    node.node.style.opacity = 1
  }

  // Jump to a slide
  jump(index) {
    // Remove styles set on the current underlined element
    if (this.currentUnderlineTextData) {
      this.currentUnderlineTextData.list.forEach(item => {
        item.node.style.opacity = ''
      })
      this.currentUnderlineTextData = null
    }
    this.currentStepNode = null
    this.currentStepIndex = index
    this.mindMap.emit(
      'demonstrate_jump',
      this.currentStepIndex,
      this.stepList.length
    )
    const step = this.stepList[index]
    // Node data for this step
    const nodeData = step.node
    // The node's uid
    const uid = nodeData.data.uid
    // Find the node instance on the canvas by uid
    const node = this.mindMap.renderer.findNodeByUid(uid)
    // If the node instance doesn't exist, expand down to it first
    if (!node) {
      this.mindMap.renderer.expandToNodeUid(uid, () => {
        const node = this.mindMap.renderer.findNodeByUid(uid)
        // If still not found after expanding, don't proceed, otherwise it loops forever
        if (node) {
          this.jump(index)
        }
      })
      return
    }
    // 1. Focus a node
    if (step.type === 'node') {
      this.currentStepNode = node
      // The node has underlined text content
      const uNodeList = this.config.openBlankMode ? node.group.find('u') : null
      if (uNodeList && uNodeList.length > 0) {
        this.currentUnderlineTextData = {
          index: 0,
          list: uNodeList,
          length: uNodeList.length
        }
      }
      // Fit to canvas
      this.mindMap.view.fit(
        () => {
          return node.group.rbox()
        },
        true,
        this.config.padding + this.config.margin
      )
      const rect = node.group.rbox()
      this.updateHighlightEl({
        left: rect.x,
        top: rect.y,
        width: rect.width,
        height: rect.height
      })
    } else {
      // 2. Focus all children of a node
      // Focus all children of the node
      const task = () => {
        // First collapse the children's children
        nodeData.children.forEach(item => {
          item.data.expand = false
        })
        this.mindMap.render(() => {
          // Fit to canvas
          this.mindMap.view.fit(
            () => {
              const res = getNodeTreeBoundingRect(node, 0, 0, 0, 0, true)
              return {
                ...res,
                x: res.left,
                y: res.top
              }
            },
            true,
            this.config.padding + this.config.margin
          )
          const res = getNodeTreeBoundingRect(node, 0, 0, 0, 0, true)
          this.updateHighlightEl(res)
        })
      }
      // If the node is collapsed, expand it first
      if (!nodeData.data.expand) {
        this.mindMap.execCommand('SET_NODE_EXPAND', node, true)
        const onRenderEnd = () => {
          this.mindMap.off('node_tree_render_end', onRenderEnd)
          task()
        }
        this.mindMap.on('node_tree_render_end', onRenderEnd)
      } else {
        // Otherwise focus directly
        task()
      }
    }
  }

  // Depth-first traversal of all nodes, returning the step list
  getStepList() {
    walk(this.mindMap.renderer.renderTree, null, node => {
      this.stepList.push({
        type: 'node',
        node
      })
      // Add summary steps
      const generalizationList = formatGetNodeGeneralization(node.data)
      generalizationList.forEach(item => {
        // Filter out nodes without a uid, otherwise it loops forever
        if (item.uid) {
          this.stepList.push({
            type: 'node',
            node: {
              data: item
            }
          })
        }
      })
      if (node.children.length > 1) {
        this.stepList.push({
          type: 'children',
          node
        })
      }
    })
  }

  // Work done before the plugin is removed
  beforePluginRemove() {
    this.unBindEvent()
  }

  // Work done before the plugin is uninstalled
  beforePluginDestroy() {
    this.unBindEvent()
  }
}

Demonstrate.instanceName = 'demonstrate'

export default Demonstrate
