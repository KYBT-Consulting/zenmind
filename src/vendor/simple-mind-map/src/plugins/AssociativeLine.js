import { walk, bfsWalk, throttle } from '../utils'
import { v4 as uuid } from 'uuid'
import {
  getAssociativeLineTargetIndex,
  computeCubicBezierPathPoints,
  cubicBezierPath,
  getNodePoint,
  computeNodePoints,
  getNodeLinePath
} from './associativeLine/associativeLineUtils'
import associativeLineControlsMethods from './associativeLine/associativeLineControls'
import associativeLineTextMethods from './associativeLine/associativeLineText'

const styleProps = [
  'associativeLineWidth',
  'associativeLineColor',
  'associativeLineActiveWidth',
  'associativeLineActiveColor',
  'associativeLineDasharray',
  'associativeLineTextColor',
  'associativeLineTextFontSize',
  'associativeLineTextLineHeight',
  'associativeLineTextFontFamily'
]

const ASSOCIATIVE_LINE_TEXT_EDIT_WRAP = 'associative-line-text-edit-warp'

// Associative line plugin
class AssociativeLine {
  constructor(opt = {}) {
    this.mindMap = opt.mindMap
    this.associativeLineDraw = this.mindMap.associativeLineDraw
    // Don't re-render lines this time
    this.isNotRenderAllLines = false
    // All current lines
    this.lineList = []
    // Currently active line
    this.activeLine = null
    // Line currently being created
    this.isCreatingLine = false // Whether a line is being created
    this.creatingStartNode = null // Start node
    this.creatingLine = null // Line during creation
    this.overlapNode = null // Target node during creation
    // Whether a node is being dragged
    this.isNodeDragging = false
    // Control points
    this.controlLine1 = null
    this.controlLine2 = null
    this.controlPoint1 = null
    this.controlPoint2 = null
    this.controlPointDiameter = 10
    this.isControlPointMousedown = false
    this.mousedownControlPointKey = ''
    this.controlPointMousemoveState = {
      pos: null,
      startPoint: null,
      endPoint: null,
      targetIndex: ''
    }
    // Throttle, otherwise it's very laggy
    this.checkOverlapNode = throttle(this.checkOverlapNode, 100, this)
    // Control point methods
    Object.keys(associativeLineControlsMethods).forEach(item => {
      this[item] = associativeLineControlsMethods[item].bind(this)
    })
    // Associative line text methods
    this.showTextEdit = false
    Object.keys(associativeLineTextMethods).forEach(item => {
      this[item] = associativeLineTextMethods[item].bind(this)
    })
    this.mindMap.addEditNodeClass(ASSOCIATIVE_LINE_TEXT_EDIT_WRAP)
    this.bindEvent()
  }

  // Listen for events
  bindEvent() {
    this.renderAllLines = this.renderAllLines.bind(this)
    this.onDrawClick = this.onDrawClick.bind(this)
    this.onNodeClick = this.onNodeClick.bind(this)
    this.removeLine = this.removeLine.bind(this)
    this.addLine = this.addLine.bind(this)
    this.onMousemove = this.onMousemove.bind(this)
    this.onNodeDragging = this.onNodeDragging.bind(this)
    this.onNodeDragend = this.onNodeDragend.bind(this)
    this.onControlPointMouseup = this.onControlPointMouseup.bind(this)
    this.onBeforeDestroy = this.onBeforeDestroy.bind(this)

    // Render lines after the node tree has rendered
    this.mindMap.on('node_tree_render_end', this.renderAllLines)
    // Re-render lines after state changes
    this.mindMap.on('data_change', this.renderAllLines)
    // Listen for canvas and node clicks to clear the active line
    this.mindMap.on('draw_click', this.onDrawClick)
    this.mindMap.on('node_click', this.onNodeClick)
    this.mindMap.on('contextmenu', this.onDrawClick)
    // Register the delete shortcut
    this.mindMap.keyCommand.addShortcut('Del|Backspace', this.removeLine)
    // Register the add line command
    this.mindMap.command.add('ADD_ASSOCIATIVE_LINE', this.addLine)
    // Listen for mousemove
    this.mindMap.on('mousemove', this.onMousemove)
    // Node drag events
    this.mindMap.on('node_dragging', this.onNodeDragging)
    this.mindMap.on('node_dragend', this.onNodeDragend)
    // Drag control points
    this.mindMap.on('mouseup', this.onControlPointMouseup)
    // Zoom event
    this.mindMap.on('scale', this.onScale)
    // Instance destroy event
    this.mindMap.on('beforeDestroy', this.onBeforeDestroy)
  }

  // Unbind events
  unBindEvent() {
    this.mindMap.off('node_tree_render_end', this.renderAllLines)
    this.mindMap.off('data_change', this.renderAllLines)
    this.mindMap.off('draw_click', this.onDrawClick)
    this.mindMap.off('node_click', this.onNodeClick)
    this.mindMap.off('contextmenu', this.onDrawClick)
    this.mindMap.keyCommand.removeShortcut('Del|Backspace', this.removeLine)
    this.mindMap.command.remove('ADD_ASSOCIATIVE_LINE', this.addLine)
    this.mindMap.off('mousemove', this.onMousemove)
    this.mindMap.off('node_dragging', this.onNodeDragging)
    this.mindMap.off('node_dragend', this.onNodeDragend)
    this.mindMap.off('mouseup', this.onControlPointMouseup)
    this.mindMap.off('scale', this.onScale)
    this.mindMap.off('beforeDestroy', this.onBeforeDestroy)
  }

  // Get the associative line style config
  // Priority: line custom style, node custom style, theme node-level style, theme top-level style
  getStyleConfig(node, toNode) {
    let lineStyle = {}
    if (toNode) {
      const associativeLineStyle = node.getData('associativeLineStyle') || {}
      lineStyle = associativeLineStyle[toNode.getData('uid')] || {}
    }
    const res = {}
    styleProps.forEach(prop => {
      if (typeof lineStyle[prop] !== 'undefined') {
        res[prop] = lineStyle[prop]
      } else {
        res[prop] = node.getStyle(prop)
      }
    })
    return res
  }

  // Remove the associative line text edit box when the instance is destroyed
  onBeforeDestroy() {
    this.hideEditTextBox()
    this.removeTextEditEl()
  }

  // Canvas click event
  onDrawClick() {
    // Cancel creating an associative line
    if (this.isCreatingLine) {
      this.cancelCreateLine()
    }
    // Deactivate associative line
    if (!this.isControlPointMousedown) {
      this.clearActiveLine()
      this.renderAllLines()
    }
  }

  // Node click event
  onNodeClick(node) {
    if (this.isCreatingLine) {
      this.completeCreateLine(node)
    } else {
      this.clearActiveLine()
      this.renderAllLines()
    }
  }

  // Create arrow
  createMarker(callback = () => {}) {
    return this.associativeLineDraw.marker(20, 20, add => {
      add.ref(12, 5)
      add.size(10, 10)
      add.attr('orient', 'auto-start-reverse')
      callback(add.path('M0,0 L2,5 L0,10 L10,5 Z'))
    })
  }

  // Check whether the line coordinates changed; use the changed coordinates if so, otherwise the defaults
  updateAllLinesPos(node, toNode, associativeLinePoint) {
    associativeLinePoint = associativeLinePoint || {}
    let [startPoint, endPoint] = computeNodePoints(node, toNode)
    let nodeRange = 0
    let nodeDir = ''
    let toNodeRange = 0
    let toNodeDir = ''
    if (associativeLinePoint.startPoint) {
      nodeRange = associativeLinePoint.startPoint.range || 0
      nodeDir = associativeLinePoint.startPoint.dir || 'right'
      startPoint = getNodePoint(node, nodeDir, nodeRange)
    }
    if (associativeLinePoint.endPoint) {
      toNodeRange = associativeLinePoint.endPoint.range || 0
      toNodeDir = associativeLinePoint.endPoint.dir || 'right'
      endPoint = getNodePoint(toNode, toNodeDir, toNodeRange)
    }
    return [startPoint, endPoint]
  }

  // Render all lines
  renderAllLines() {
    if (this.isNotRenderAllLines) {
      this.isNotRenderAllLines = false
      return
    }
    // Remove first
    this.removeAllLines()
    this.removeControls()
    this.clearActiveLine()
    let tree = this.mindMap.renderer.root
    if (!tree) return
    let idToNode = new Map()
    let nodeToIds = new Map()
    walk(
      tree,
      null,
      cur => {
        if (!cur) return
        let data = cur.getData()
        if (
          data.associativeLineTargets &&
          data.associativeLineTargets.length > 0
        ) {
          nodeToIds.set(cur, data.associativeLineTargets)
        }
        if (data.uid) {
          idToNode.set(data.uid, cur)
        }
      },
      () => {},
      true,
      0
    )
    nodeToIds.forEach((ids, node) => {
      ids.forEach((uid, index) => {
        let toNode = idToNode.get(uid)
        if (!node || !toNode) return
        const associativeLinePoint = (node.getData('associativeLinePoint') ||
          [])[index]
        // Switching structure and layout both update coordinates
        const [startPoint, endPoint] = this.updateAllLinesPos(
          node,
          toNode,
          associativeLinePoint
        )
        this.drawLine(startPoint, endPoint, node, toNode)
      })
    })
  }

  // Draw lines
  drawLine(startPoint, endPoint, node, toNode) {
    let {
      associativeLineWidth,
      associativeLineColor,
      associativeLineActiveWidth,
      associativeLineDasharray
    } = this.getStyleConfig(node, toNode)
    // Arrow
    let markerPath = null
    const marker = this.createMarker(p => {
      markerPath = p
    })
    markerPath
      .stroke({ color: associativeLineColor })
      .fill({ color: associativeLineColor })
    // Path
    let { path: pathStr, controlPoints } = getNodeLinePath(
      startPoint,
      endPoint,
      node,
      toNode
    )
    // Dashes
    let path = this.associativeLineDraw.path()
    path
      .stroke({
        width: associativeLineWidth,
        color: associativeLineColor,
        dasharray: associativeLineDasharray || '6,4'
      })
      .fill({ color: 'none' })
    path.plot(pathStr)
    path.marker('end', marker)
    // Invisible click line
    let clickPath = this.associativeLineDraw.path()
    clickPath
      .stroke({ width: associativeLineActiveWidth, color: 'transparent' })
      .fill({ color: 'none' })
    clickPath.plot(pathStr)
    // Text
    let text = this.createText({
      path,
      clickPath,
      markerPath,
      node,
      toNode,
      startPoint,
      endPoint,
      controlPoints
    })
    // Click event
    clickPath.click(e => {
      e.stopPropagation()
      this.setActiveLine({
        path,
        clickPath,
        markerPath,
        text,
        node,
        toNode,
        startPoint,
        endPoint,
        controlPoints
      })
    })
    // Double-click to edit the associative line text
    clickPath.dblclick(() => {
      if (!this.activeLine) return
      this.showEditTextBox(text)
    })
    // Render associative line text
    this.renderText(this.getText(node, toNode), path, text, node, toNode)
    this.lineList.push([path, clickPath, text, node, toNode])
  }

  // Update the active line's style, typically after customizing a node's associative line style
  // Calling node.setStyle updates the line immediately, but the line loses its active state
  // So call node.setData to update the data, then this method to update the style, keeping the line active
  updateActiveLineStyle() {
    if (!this.activeLine) return
    this.isNotRenderAllLines = true
    const [path, clickPath, text, node, toNode, markerPath] = this.activeLine
    const {
      associativeLineWidth,
      associativeLineColor,
      associativeLineDasharray,
      associativeLineActiveWidth,
      associativeLineActiveColor,
      associativeLineTextColor,
      associativeLineTextFontFamily,
      associativeLineTextFontSize
    } = this.getStyleConfig(node, toNode)
    path
      .stroke({
        width: associativeLineWidth,
        color: associativeLineColor,
        dasharray: associativeLineDasharray || '6,4'
      })
      .fill({ color: 'none' })
    clickPath
      .stroke({
        width: associativeLineActiveWidth,
        color: associativeLineActiveColor
      })
      .fill({ color: 'none' })
    markerPath
      .stroke({ color: associativeLineColor })
      .fill({ color: associativeLineColor })
    text.find('text').forEach(textNode => {
      textNode
        .fill({
          color: associativeLineTextColor
        })
        .css({
          'font-family': associativeLineTextFontFamily,
          'font-size': associativeLineTextFontSize + 'px'
        })
    })
    if (this.controlLine1) {
      this.controlLine1.stroke({ color: associativeLineActiveColor })
    }
    if (this.controlLine2) {
      this.controlLine2.stroke({ color: associativeLineActiveColor })
    }
    if (this.controlPoint1) {
      this.controlPoint1.stroke({ color: associativeLineActiveColor })
    }
    if (this.controlPoint2) {
      this.controlPoint2.stroke({ color: associativeLineActiveColor })
    }
    this.updateTextPos(path, text)
  }

  // Activate an associative line
  setActiveLine({
    path,
    clickPath,
    markerPath,
    text,
    node,
    toNode,
    startPoint,
    endPoint,
    controlPoints
  }) {
    let { associativeLineActiveColor } = this.getStyleConfig(node, toNode)
    // If a node is active, deactivate it
    this.mindMap.execCommand('CLEAR_ACTIVE_NODE')
    // Otherwise clear the current line's active state, if any
    this.clearActiveLine()
    // Save the active line info
    this.activeLine = [path, clickPath, text, node, toNode, markerPath]
    // Show the invisible click line
    clickPath.stroke({ color: associativeLineActiveColor })
    // If no line text has been entered, show the default text
    if (!this.getText(node, toNode)) {
      this.renderText(
        this.mindMap.opt.defaultAssociativeLineText,
        path,
        text,
        node,
        toNode
      )
    }
    // Render control points and lines
    this.renderControls(
      startPoint,
      endPoint,
      controlPoints[0],
      controlPoints[1],
      node,
      toNode
    )
    this.mindMap.emit('associative_line_click', path, clickPath, node, toNode)
    this.front()
  }

  // Remove all lines
  removeAllLines() {
    this.lineList.forEach(line => {
      line[0].remove()
      line[1].remove()
      line[2].remove()
    })
    this.lineList = []
  }

  // Start creating a line from the active node
  createLineFromActiveNode() {
    if (this.mindMap.renderer.activeNodeList.length <= 0) return
    let node = this.mindMap.renderer.activeNodeList[0]
    this.createLine(node)
  }

  // Create line
  createLine(fromNode) {
    let {
      associativeLineWidth,
      associativeLineColor,
      associativeLineDasharray
    } = this.getStyleConfig(fromNode)
    if (this.isCreatingLine || !fromNode) return
    this.front()
    this.isCreatingLine = true
    this.creatingStartNode = fromNode
    this.creatingLine = this.associativeLineDraw.path()
    this.creatingLine
      .stroke({
        width: associativeLineWidth,
        color: associativeLineColor,
        dasharray: associativeLineDasharray || '6,4'
      })
      .fill({ color: 'none' })
    // Arrow
    let markerPath = null
    const marker = this.createMarker(p => {
      markerPath = p
    })
    markerPath
      .stroke({ color: associativeLineColor })
      .fill({ color: associativeLineColor })
    this.creatingLine.marker('end', marker)
  }

  // Cancel creating an associative line
  cancelCreateLine() {
    this.isCreatingLine = false
    this.creatingStartNode = null
    this.creatingLine.remove()
    this.creatingLine = null
    this.overlapNode = null
    this.back()
  }

  // Mousemove event
  onMousemove(e) {
    this.onControlPointMousemove(e)
    this.updateCreatingLine(e)
  }

  // Update the line being created
  updateCreatingLine(e) {
    if (!this.isCreatingLine) return
    let { x, y } = this.getTransformedEventPos(e)
    let startPoint = getNodePoint(this.creatingStartNode)
    let offsetX = x > startPoint.x ? -10 : 10
    let pathStr = cubicBezierPath(startPoint.x, startPoint.y, x + offsetX, y)
    this.creatingLine.plot(pathStr)
    this.checkOverlapNode(x, y)
  }

  // Get coordinates from the transformed mouse event
  getTransformedEventPos(e) {
    let { x, y } = this.mindMap.toPos(e.clientX, e.clientY)
    let { scaleX, scaleY, translateX, translateY } =
      this.mindMap.draw.transform()
    return {
      x: (x - translateX) / scaleX,
      y: (y - translateY) / scaleY
    }
  }

  // Compute node offset
  getNodePos(node) {
    const { scaleX, scaleY, translateX, translateY } =
      this.mindMap.draw.transform()
    const { left, top, width, height } = node
    let translateLeft = left * scaleX + translateX
    let translateTop = top * scaleY + translateY
    return {
      left,
      top,
      translateLeft,
      translateTop,
      width,
      height
    }
  }

  // Detect the target node under the mouse
  checkOverlapNode(x, y) {
    this.overlapNode = null
    bfsWalk(this.mindMap.renderer.root, node => {
      if (node.getData('isActive')) {
        this.mindMap.execCommand('SET_NODE_ACTIVE', node, false)
      }
      if (node.uid === this.creatingStartNode.uid || this.overlapNode) {
        return
      }
      let { left, top, width, height } = node
      let right = left + width
      let bottom = top + height
      if (x >= left && x <= right && y >= top && y <= bottom) {
        this.overlapNode = node
      }
    })
    if (this.overlapNode && !this.overlapNode.getData('isActive')) {
      this.mindMap.execCommand('SET_NODE_ACTIVE', this.overlapNode, true)
    }
  }

  // Finish creating the line
  completeCreateLine(node) {
    if (this.creatingStartNode.uid === node.uid) return
    const { beforeAssociativeLineConnection } = this.mindMap.opt
    let stop = false
    if (typeof beforeAssociativeLineConnection === 'function') {
      stop = beforeAssociativeLineConnection(node)
    }
    if (stop) return
    this.addLine(this.creatingStartNode, node)
    if (this.overlapNode && this.overlapNode.getData('isActive')) {
      this.mindMap.execCommand('SET_NODE_ACTIVE', this.overlapNode, false)
    }
    this.cancelCreateLine()
  }

  // Add line
  addLine(fromNode, toNode) {
    if (!fromNode || !toNode) return
    // Generate an id for the target node if it has none
    let uid = toNode.getData('uid')
    if (!uid) {
      uid = uuid()
      this.mindMap.execCommand('SET_NODE_DATA', toNode, {
        uid
      })
    }
    // Save the target node id
    let list = fromNode.getData('associativeLineTargets') || []
    // Block adding the line if it already connects to the same id
    const sameLine = list.some(item => item === uid)
    if (sameLine) {
      return
    }
    list.push(uid)
    // Save control points
    let [startPoint, endPoint] = computeNodePoints(fromNode, toNode)
    let controlPoints = computeCubicBezierPathPoints(
      startPoint.x,
      startPoint.y,
      endPoint.x,
      endPoint.y
    )
    // Check for a fixed-position config
    const { associativeLineInitPointsPosition } = this.mindMap.opt
    if (associativeLineInitPointsPosition) {
      const { from, to } = associativeLineInitPointsPosition
      if (from) {
        startPoint.dir = from
      }
      if (to) {
        endPoint.dir = to
      }
    }
    let offsetList =
      fromNode.getData('associativeLineTargetControlOffsets') || []
    // The offset between control point and endpoint is saved, otherwise the control point would stay put when the node moves and the line would be wrong
    offsetList[list.length - 1] = [
      {
        x: controlPoints[0].x - startPoint.x,
        y: controlPoints[0].y - startPoint.y
      },
      {
        x: controlPoints[1].x - endPoint.x,
        y: controlPoints[1].y - endPoint.y
      }
    ]
    let associativeLinePoint = fromNode.getData('associativeLinePoint') || []
    // Record the line's start and end coordinates
    associativeLinePoint[list.length - 1] = { startPoint, endPoint }
    this.mindMap.execCommand('SET_NODE_DATA', fromNode, {
      associativeLineTargets: list,
      associativeLineTargetControlOffsets: offsetList,
      associativeLinePoint
    })
  }

  // Delete line
  removeLine() {
    if (!this.activeLine) return
    let [, , , node, toNode] = this.activeLine
    this.removeControls()
    let {
      associativeLineTargets,
      associativeLinePoint,
      associativeLineTargetControlOffsets,
      associativeLineText,
      associativeLineStyle
    } = node.getData()
    associativeLinePoint = associativeLinePoint || []
    let targetIndex = getAssociativeLineTargetIndex(node, toNode)
    // Update associative line text data
    let newAssociativeLineText = {}
    if (associativeLineText) {
      Object.keys(associativeLineText).forEach(item => {
        if (item !== toNode.getData('uid')) {
          newAssociativeLineText[item] = associativeLineText[item]
        }
      })
    }
    // Update associative line style data
    let newAssociativeLineStyle = {}
    if (associativeLineStyle) {
      Object.keys(associativeLineStyle).forEach(item => {
        if (item !== toNode.getData('uid')) {
          newAssociativeLineStyle[item] = associativeLineStyle[item]
        }
      })
    }
    this.mindMap.execCommand('SET_NODE_DATA', node, {
      // Target
      associativeLineTargets: associativeLineTargets.filter((_, index) => {
        return index !== targetIndex
      }),
      // Line coordinates
      associativeLinePoint: associativeLinePoint.filter((_, index) => {
        return index !== targetIndex
      }),
      // Offset
      associativeLineTargetControlOffsets: associativeLineTargetControlOffsets
        ? associativeLineTargetControlOffsets.filter((_, index) => {
            return index !== targetIndex
          })
        : [],
      // Text
      associativeLineText: newAssociativeLineText,
      // Styles
      associativeLineStyle: newAssociativeLineStyle
    })
  }

  // Clear the active line
  clearActiveLine() {
    if (this.activeLine) {
      let [, clickPath, text, node, toNode] = this.activeLine
      clickPath.stroke({
        color: 'transparent'
      })
      // Hide the associative line text edit box
      this.hideEditTextBox()
      // If the line has no text, clear the text node
      if (!this.getText(node, toNode)) {
        text.clear()
      }
      this.activeLine = null
      this.removeControls()
      this.back()
      this.mindMap.emit('associative_line_deactivate')
    }
  }

  // Handle node dragging event
  onNodeDragging() {
    if (this.isNodeDragging) return
    this.isNodeDragging = true
    this.lineList.forEach(line => {
      line[0].hide()
      line[1].hide()
      line[2].hide()
    })
    this.hideControls()
  }

  // Handle node drag end event
  onNodeDragend() {
    if (!this.isNodeDragging) return
    this.lineList.forEach(line => {
      line[0].show()
      line[1].show()
      line[2].show()
    })
    this.showControls()
    this.isNodeDragging = false
  }

  // Show associative lines on top
  front() {
    if (this.mindMap.opt.associativeLineIsAlwaysAboveNode) return
    this.associativeLineDraw.front()
  }

  // Return associative lines to their original layer
  back() {
    if (this.mindMap.opt.associativeLineIsAlwaysAboveNode) return
    this.associativeLineDraw.back() // Bottom-most
    this.associativeLineDraw.forward() // Above the line layer
  }

  // Work done before the plugin is removed
  beforePluginRemove() {
    this.mindMap.deleteEditNodeClass(ASSOCIATIVE_LINE_TEXT_EDIT_WRAP)
    this.unBindEvent()
  }

  // Work done before the plugin is uninstalled
  beforePluginDestroy() {
    this.mindMap.deleteEditNodeClass(ASSOCIATIVE_LINE_TEXT_EDIT_WRAP)
    this.unBindEvent()
  }
}

AssociativeLine.instanceName = 'associativeLine'

export default AssociativeLine
