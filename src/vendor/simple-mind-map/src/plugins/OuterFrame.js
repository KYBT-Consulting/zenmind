import {
  formatDataToArray,
  walk,
  getNodeListBoundingRect,
  createUid
} from '../utils'
import {
  parseAddNodeList,
  getNodeOuterFrameList
} from './outerFrame/outerFrameUtils'
import outerFrameTextMethods from './outerFrame/outerFrameText'

// Default outer frame style
const defaultStyle = {
  // Outer frame corner radius
  radius: 5,
  // Outer frame border width
  strokeWidth: 2,
  // Outer frame border color
  strokeColor: '#0984e3',
  // Outer frame border dash style
  strokeDasharray: '5,5',
  // Outer frame fill color
  fill: 'rgba(9,132,227,0.05)',
  // Outer frame text font size
  fontSize: 14,
  // Outer frame text font family
  fontFamily: 'system-ui, -apple-system, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif',
  // Bold
  fontWeight: 'normal', // bold
  // Italic
  fontStyle: 'normal', // italic
  // Outer frame text color
  color: '#fff',
  // Outer frame text line height
  lineHeight: 1.2,
  // Outer frame text background
  textFill: '#0984e3',
  // Outer frame text corner radius
  textFillRadius: 5,
  // Outer frame text padding: left, top, right, bottom
  textFillPadding: [5, 5, 5, 5],
  // Horizontal position of the outer frame text, relative to the frame
  textAlign: 'left' // left, center, right
}

const OUTER_FRAME_TEXT_EDIT_WRAP = 'outer-frame-text-edit-warp'

// Outer frame plugin
class OuterFrame {
  constructor(opt = {}) {
    this.mindMap = opt.mindMap
    this.draw = null
    this.createDrawContainer()
    this.isNotRenderOuterFrames = false
    this.textNodeList = []
    this.outerFrameElList = []
    this.activeOuterFrame = null
    // Text methods
    this.textEditNode = null
    this.showTextEdit = false
    Object.keys(outerFrameTextMethods).forEach(item => {
      this[item] = outerFrameTextMethods[item].bind(this)
    })
    this.mindMap.addEditNodeClass(OUTER_FRAME_TEXT_EDIT_WRAP)
    this.bindEvent()
  }

  // Create container
  createDrawContainer() {
    this.draw = this.mindMap.draw.group()
    this.draw.addClass('smm-outer-frame-container')
    this.draw.back() // Bottom-most
    this.draw.forward() // Above the line layer
  }

  // Bind events
  bindEvent() {
    this.renderOuterFrames = this.renderOuterFrames.bind(this)
    this.mindMap.on('node_tree_render_end', this.renderOuterFrames)
    this.mindMap.on('data_change', this.renderOuterFrames)
    // Listen for canvas and node clicks to clear the active line
    this.clearActiveOuterFrame = this.clearActiveOuterFrame.bind(this)
    this.mindMap.on('draw_click', this.clearActiveOuterFrame)
    this.mindMap.on('node_click', this.clearActiveOuterFrame)
    // Zoom event
    this.mindMap.on('scale', this.onScale)
    // Instance destroy event
    this.onBeforeDestroy = this.onBeforeDestroy.bind(this)
    this.mindMap.on('beforeDestroy', this.onBeforeDestroy)

    this.addOuterFrame = this.addOuterFrame.bind(this)
    this.mindMap.command.add('ADD_OUTER_FRAME', this.addOuterFrame)

    this.removeActiveOuterFrame = this.removeActiveOuterFrame.bind(this)
    this.mindMap.keyCommand.addShortcut(
      'Del|Backspace',
      this.removeActiveOuterFrame
    )
  }

  // Unbind events
  unBindEvent() {
    this.mindMap.off('node_tree_render_end', this.renderOuterFrames)
    this.mindMap.off('data_change', this.renderOuterFrames)
    this.mindMap.off('draw_click', this.clearActiveOuterFrame)
    this.mindMap.off('node_click', this.clearActiveOuterFrame)
    this.mindMap.off('scale', this.onScale)
    this.mindMap.off('beforeDestroy', this.onBeforeDestroy)
    this.mindMap.command.remove('ADD_OUTER_FRAME', this.addOuterFrame)
    this.mindMap.keyCommand.removeShortcut(
      'Del|Backspace',
      this.removeActiveOuterFrame
    )
  }

  // Remove the associative line text edit box when the instance is destroyed
  onBeforeDestroy() {
    this.hideEditTextBox()
    this.removeTextEditEl()
  }

  // Add outer frame data to nodes
  /*
  config: {
    text: '',
    radius: 5,
    strokeWidth: 2,
    strokeColor: '#0984e3',
    strokeDasharray: '5,5',
    fill: 'rgba(9,132,227,0.05)'
  }
  */
  addOuterFrame(appointNodes, config = {}) {
    appointNodes = formatDataToArray(appointNodes)
    const activeNodeList = this.mindMap.renderer.activeNodeList
    if (activeNodeList.length <= 0 && appointNodes.length <= 0) {
      return
    }
    let nodeList = appointNodes.length > 0 ? appointNodes : activeNodeList
    nodeList = nodeList.filter(node => {
      return !node.isRoot && !node.isGeneralization
    })
    const list = parseAddNodeList(nodeList)
    list.forEach(({ node, range }) => {
      const childNodeList = node.children.slice(range[0], range[1] + 1)
      const groupId = createUid()
      childNodeList.forEach(child => {
        let outerFrame = child.getData('outerFrame')
        // Check whether this outer frame already exists
        if (outerFrame) {
          outerFrame = {
            ...outerFrame,
            ...config,
            groupId
          }
        } else {
          outerFrame = {
            ...config,
            groupId
          }
        }
        this.mindMap.execCommand('SET_NODE_DATA', child, {
          outerFrame
        })
      })
    })
  }

  // Get the active outer frame
  getActiveOuterFrame() {
    return this.activeOuterFrame
      ? {
          ...this.activeOuterFrame
        }
      : null
  }

  // Delete the active outer frame
  removeActiveOuterFrame() {
    if (!this.activeOuterFrame) return
    const { node, range } = this.activeOuterFrame
    this.getRangeNodeList(node, range).forEach(child => {
      this.mindMap.execCommand('SET_NODE_DATA', child, {
        outerFrame: null
      })
    })
    this.mindMap.emit('outer_frame_delete')
  }

  // Delete the active outer frame's text
  removeActiveOuterFrameText() {
    this.updateActiveOuterFrame({
      text: ''
    })
  }

  // Update the active outer frame
  updateActiveOuterFrame(config = {}) {
    if (!this.activeOuterFrame) return
    this.isNotRenderOuterFrames = true
    const { el, node, range } = this.activeOuterFrame
    let newStrokeDasharray = ''
    this.getRangeNodeList(node, range).forEach(node => {
      const outerFrame = node.getData('outerFrame')
      const newData = {
        ...outerFrame,
        ...config
      }
      newStrokeDasharray = newData.strokeDasharray
      this.mindMap.execCommand('SET_NODE_DATA', node, {
        outerFrame: newData
      })
    })
    el.cacheStyle = {
      dasharray: newStrokeDasharray
    }
    this.updateOuterFrameStyle()
  }

  // Update the active outer frame's style
  updateOuterFrameStyle() {
    const { el, node, range, textNode } = this.activeOuterFrame
    const firstNode = this.getNodeRangeFirstNode(node, range)
    const styleConfig = this.getStyle(firstNode)
    this.styleOuterFrame(el, {
      ...styleConfig,
      strokeDasharray: 'none'
    })
    const text = this.getText(firstNode)
    this.renderText(text, el, textNode, node, range)
  }

  // Get a node's children with outer frames in the given range
  getRangeNodeList(node, range) {
    return node.children.slice(range[0], range[1] + 1).filter(child => {
      return child.getData('outerFrame')
    })
  }

  // Get a node's first child with an outer frame in the given range
  getNodeRangeFirstNode(node, range) {
    return node.children[range[0]]
  }

  // Render outer frames
  renderOuterFrames() {
    if (this.isNotRenderOuterFrames) {
      this.isNotRenderOuterFrames = false
      return
    }
    this.clearActiveOuterFrame()
    this.clearTextNodes()
    this.clearOuterFrameElList()
    let tree = this.mindMap.renderer.root
    if (!tree) return
    const t = this.mindMap.draw.transform()
    const { outerFramePaddingX, outerFramePaddingY } = this.mindMap.opt
    walk(
      tree,
      null,
      cur => {
        if (!cur) return
        const outerFrameList = getNodeOuterFrameList(cur)
        if (outerFrameList && outerFrameList.length > 0) {
          outerFrameList.forEach(({ nodeList, range }) => {
            if (range[0] === -1 || range[1] === -1) return
            const { left, top, width, height } =
              getNodeListBoundingRect(nodeList)
            if (
              !Number.isFinite(left) ||
              !Number.isFinite(top) ||
              !Number.isFinite(width) ||
              !Number.isFinite(height)
            )
              return
            const el = this.createOuterFrameEl(
              (left -
                outerFramePaddingX -
                this.mindMap.elRect.left -
                t.translateX) /
                t.scaleX,
              (top -
                outerFramePaddingY -
                this.mindMap.elRect.top -
                t.translateY) /
                t.scaleY,
              (width + outerFramePaddingX * 2) / t.scaleX,
              (height + outerFramePaddingY * 2) / t.scaleY,
              this.getStyle(nodeList[0]) // Use the first node's outer frame style
            )
            // Render text, if any
            const textNode = this.createText(el, cur, range)
            this.textNodeList.push(textNode)
            this.renderText(this.getText(nodeList[0]), el, textNode, cur, range)
            el.on('click', e => {
              e.stopPropagation()
              this.setActiveOuterFrame(el, cur, range, textNode)
            })
          })
        }
      },
      () => {},
      true,
      0
    )
  }

  // Activate outer frame
  setActiveOuterFrame(el, node, range, textNode) {
    this.mindMap.execCommand('CLEAR_ACTIVE_NODE')
    this.clearActiveOuterFrame()
    this.activeOuterFrame = {
      el,
      node,
      range,
      textNode
    }
    el.stroke({
      dasharray: 'none'
    })
    // If no text has been entered, show the default text
    if (!this.getText(this.getNodeRangeFirstNode(node, range))) {
      this.renderText(
        this.mindMap.opt.defaultOuterFrameText,
        el,
        textNode,
        node,
        range
      )
    }
    this.mindMap.emit('outer_frame_active', el, node, range)
  }

  // Clear the active outer frame
  clearActiveOuterFrame() {
    if (!this.activeOuterFrame) return
    const { el, textNode, node, range } = this.activeOuterFrame
    el.stroke({
      dasharray: el.cacheStyle.dasharray || defaultStyle.strokeDasharray
    })
    // Hide the text edit box
    this.hideEditTextBox()
    // If no text has been entered, hide it
    if (!this.getText(this.getNodeRangeFirstNode(node, range))) {
      textNode.clear()
    }
    this.activeOuterFrame = null
    this.mindMap.emit('outer_frame_deactivate')
  }

  // Get the given outer frame's style
  getStyle(node) {
    return { ...defaultStyle, ...(node.getData('outerFrame') || {}) }
  }

  // Create outer frame element
  createOuterFrameEl(x, y, width, height, styleConfig = {}) {
    const el = this.draw.rect().size(width, height).x(x).y(y)
    this.styleOuterFrame(el, styleConfig)
    el.cacheStyle = {
      dasharray: styleConfig.strokeDasharray
    }
    this.outerFrameElList.push(el)
    return el
  }

  // Set outer frame style
  styleOuterFrame(el, styleConfig) {
    el.radius(styleConfig.radius)
      .stroke({
        width: styleConfig.strokeWidth,
        color: styleConfig.strokeColor,
        dasharray: styleConfig.strokeDasharray
      })
      .fill({
        color: styleConfig.fill
      })
  }

  // Clear text elements
  clearTextNodes() {
    this.textNodeList.forEach(item => {
      item.remove()
    })
  }

  // Clear outer frame elements
  clearOuterFrameElList() {
    this.outerFrameElList.forEach(item => {
      item.remove()
    })
    this.outerFrameElList = []
    this.activeOuterFrame = null
  }

  // Work done before the plugin is removed
  beforePluginRemove() {
    this.mindMap.deleteEditNodeClass(OUTER_FRAME_TEXT_EDIT_WRAP)
    this.unBindEvent()
  }

  // Work done before the plugin is uninstalled
  beforePluginDestroy() {
    this.mindMap.deleteEditNodeClass(OUTER_FRAME_TEXT_EDIT_WRAP)
    this.unBindEvent()
  }
}

OuterFrame.instanceName = 'outerFrame'
OuterFrame.defaultStyle = defaultStyle

export default OuterFrame
