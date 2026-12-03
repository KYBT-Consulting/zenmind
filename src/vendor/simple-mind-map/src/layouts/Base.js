import MindMapNode from '../core/render/node/MindMapNode'
import { CONSTANTS, initRootNodePositionMap } from '../constants/constant'
import Lru from '../utils/Lru'
import { createUid } from '../utils/index'

//  Layout base class
class Base {
  //  Constructor
  constructor(renderer) {
    // Render instance
    this.renderer = renderer
    // Control instance
    this.mindMap = renderer.mindMap
    // Drawing object
    this.draw = this.mindMap.draw
    this.lineDraw = this.mindMap.lineDraw
    // Root node
    this.root = null
    this.lru = new Lru(this.mindMap.opt.maxNodeCacheCount)
    // When initRootNodePosition isn't the default, the offset between the root position and its position under the default config
    this.rootNodeCenterOffset = null
  }

  //  Compute node positions
  doLayout() {
    throw new Error('The computed method is required and must be overridden by subclasses!')
  }

  //  Lines
  renderLine() {
    throw new Error('The renderLine method is required and must be overridden by subclasses!')
  }

  //  Position expand/collapse buttons
  renderExpandBtn() {
    throw new Error('The renderExpandBtn method is required and must be overridden by subclasses!')
  }

  //  Summary nodes
  renderGeneralization() {}

  // Cache nodes by uid
  cacheNode(uid, node) {
    // Record the nodes in this render
    this.renderer.nodeCache[uid] = node
    // Cache all rendered nodes
    this.lru.add(uid, node)
  }

  // Check whether this source requires recomputing node sizes
  checkIsNeedResizeSources() {
    return this.renderer.checkHasRenderSource(CONSTANTS.CHANGE_THEME)
  }

  // Level type changed
  checkIsLayerTypeChange(oldIndex, newIndex) {
    if (oldIndex >= 2 && newIndex >= 2) return false
    if (oldIndex >= 2 && newIndex < 2) return true
    if (oldIndex < 2 && newIndex >= 2) return true
  }

  // Check whether a layout change requires re-rendering expand/collapse button placeholders
  checkIsLayoutChangeRerenderExpandBtnPlaceholderRect(node) {
    if (this.renderer.checkHasRenderSource(CONSTANTS.CHANGE_LAYOUT)) {
      node.needRerenderExpandBtnPlaceholderRect = true
    }
  }

  // Whether the node data changed
  checkIsNodeDataChange(lastData, curData) {
    if (lastData) {
      // Compare ignoring active and expanded state
      lastData = typeof lastData === 'string' ? JSON.parse(lastData) : lastData
      lastData.isActive = curData.isActive
      lastData.expand = curData.expand
      lastData = JSON.stringify(lastData)
    } else {
      // Compare only when both have data
      return false
    }
    return lastData !== JSON.stringify(curData)
  }

  // Check whether library prefix or suffix content changed
  checkNodeFixChange(newNode, nodeInnerPrefixData, nodeInnerPostfixData) {
    // Whether library prefix content changed
    let isNodeInnerPrefixChange = false
    this.mindMap.nodeInnerPrefixList.forEach(item => {
      if (item.updateNodeData) {
        const isChange = item.updateNodeData(newNode, nodeInnerPrefixData)
        if (isChange) {
          isNodeInnerPrefixChange = isChange
        }
      }
    })
    // Whether library suffix content changed
    let isNodeInnerPostfixChange = false
    this.mindMap.nodeInnerPostfixList.forEach(item => {
      if (item.updateNodeData) {
        const isChange = item.updateNodeData(newNode, nodeInnerPostfixData)
        if (isChange) {
          isNodeInnerPostfixChange = isChange
        }
      }
    })
    return isNodeInnerPrefixChange || isNodeInnerPostfixChange
  }

  //  Create node instance
  createNode(data, parent, isRoot, layerIndex, index, ancestors) {
    // Create node
    // Library prefix content data
    const nodeInnerPrefixData = {}
    this.mindMap.nodeInnerPrefixList.forEach(item => {
      if (item.createNodeData) {
        const [key, value] = item.createNodeData({
          data,
          parent,
          ancestors,
          layerIndex,
          index
        })
        nodeInnerPrefixData[key] = value
      }
    })
    // Library suffix content data
    const nodeInnerPostfixData = {}
    this.mindMap.nodeInnerPostfixList.forEach(item => {
      if (item.createNodeData) {
        const [key, value] = item.createNodeData({
          data,
          parent,
          ancestors,
          layerIndex,
          index
        })
        nodeInnerPostfixData[key] = value
      }
    })
    const uid = data.data.uid
    let newNode = null
    // If the data holds a node reference, reuse that node
    if (data && data._node && !this.renderer.reRender) {
      newNode = data._node
      // Node level changed
      const isLayerTypeChange = this.checkIsLayerTypeChange(
        newNode.layerIndex,
        layerIndex
      )
      newNode.reset()
      newNode.layerIndex = layerIndex
      if (isRoot) {
        newNode.isRoot = true
      } else {
        newNode.parent = parent._node
      }
      this.cacheNode(data._node.uid, newNode)
      this.checkIsLayoutChangeRerenderExpandBtnPlaceholderRect(newNode)
      // Whether library prefix or suffix content changed
      const isNodeInnerFixChange = this.checkNodeFixChange(
        newNode,
        nodeInnerPrefixData,
        nodeInnerPostfixData
      )
      // Theme or theme config changed
      const isResizeSource = this.checkIsNeedResizeSources()
      // Node data changed
      const isNodeDataChange = this.checkIsNodeDataChange(
        data._node.nodeDataSnapshot,
        data.data
      )
      // Recompute node size and layout
      if (
        isResizeSource ||
        isNodeDataChange ||
        isLayerTypeChange ||
        newNode.getData('resetRichText') ||
        newNode.getData('needUpdate') ||
        isNodeInnerFixChange
      ) {
        newNode.getSize()
        newNode.needLayout = true
      }
      this.checkGetGeneralizationChange(newNode, isResizeSource)
    } else if (
      (this.lru.has(uid) || this.renderer.lastNodeCache[uid]) &&
      !this.renderer.reRender
    ) {
      // No node instance on the node data
      // But a cached node was found in the node cache pool by uid
      // Or the node was found in the previous render's cache
      // It can also be reused directly
      newNode = this.lru.get(uid) || this.renderer.lastNodeCache[uid]
      // Save this node's previous data
      const lastData = JSON.stringify(newNode.getData())
      // Node level changed
      const isLayerTypeChange = this.checkIsLayerTypeChange(
        newNode.layerIndex,
        layerIndex
      )
      newNode.reset()
      newNode.nodeData = newNode.handleData(data || {})
      newNode.layerIndex = layerIndex
      if (isRoot) {
        newNode.isRoot = true
      } else {
        newNode.parent = parent._node
      }
      this.cacheNode(uid, newNode)
      this.checkIsLayoutChangeRerenderExpandBtnPlaceholderRect(newNode)
      data._node = newNode
      // Theme or theme config changes require recomputing node size and layout
      const isResizeSource = this.checkIsNeedResizeSources()
      // Node data changed
      const isNodeDataChange = this.checkIsNodeDataChange(lastData, data.data)
      // Whether library prefix or suffix content changed
      const isNodeInnerFixChange = this.checkNodeFixChange(
        newNode,
        nodeInnerPrefixData,
        nodeInnerPostfixData
      )
      // Recompute node size and layout
      if (
        isResizeSource ||
        isNodeDataChange ||
        isLayerTypeChange ||
        newNode.getData('resetRichText') ||
        newNode.getData('needUpdate') ||
        isNodeInnerFixChange
      ) {
        newNode.getSize()
        newNode.needLayout = true
      }
      this.checkGetGeneralizationChange(newNode, isResizeSource)
    } else {
      // Create new node
      const newUid = uid || createUid()
      newNode = new MindMapNode({
        data,
        uid: newUid,
        renderer: this.renderer,
        mindMap: this.mindMap,
        draw: this.draw,
        layerIndex,
        isRoot,
        parent: !isRoot ? parent._node : null,
        ...nodeInnerPrefixData
      })
      // Save the uid on the data so the node can be reused
      data.data.uid = newUid
      this.cacheNode(newUid, newNode)
      // Link the data to the actual node
      data._node = newNode
    }
    // If this node data is active, add it to the active node list
    if (data.data.isActive) {
      this.renderer.addNodeToActiveList(newNode)
    }
    // If the node is in the active node list, add the active state
    if (this.mindMap.renderer.findActiveNodeIndex(newNode) !== -1) {
      newNode.setData({
        isActive: true
      })
    }
    // Root node
    if (isRoot) {
      this.root = newNode
    } else {
      // Link both ways
      parent._node.addChildren(newNode)
    }
    return newNode
  }

  // Check whether summary nodes need updating
  checkGetGeneralizationChange(node, isResizeSource) {
    const generalizationList = node.getData('generalization')
    if (
      generalizationList &&
      node._generalizationList &&
      node._generalizationList.length > 0
    ) {
      node._generalizationList.forEach((item, index) => {
        const gNode = item.generalizationNode
        const oldData = gNode.getData()
        const newData = generalizationList[index]
        if (
          isResizeSource ||
          (newData && JSON.stringify(oldData) !== JSON.stringify(newData))
        ) {
          if (newData) {
            gNode.nodeData.data = newData
          }
          gNode.getSize()
          gNode.needLayout = true
        }
      })
    }
  }

  // Format node position
  formatPosition(value, size, nodeSize) {
    if (typeof value === 'number') {
      return value
    } else if (initRootNodePositionMap[value] !== undefined) {
      return size * initRootNodePositionMap[value]
    } else if (/^\d\d*%$/.test(value)) {
      return (Number.parseFloat(value) / 100) * size
    } else {
      return (size - nodeSize) / 2
    }
  }

  // Normalize the initRootNodePosition config
  formatInitRootNodePosition(pos) {
    const { CENTER } = CONSTANTS.INIT_ROOT_NODE_POSITION
    if (!pos || !Array.isArray(pos) || pos.length < 2) {
      pos = [CENTER, CENTER]
    }
    return pos
  }

  //  Position the node at the canvas center
  setNodeCenter(node, position) {
    let { initRootNodePosition } = this.mindMap.opt
    initRootNodePosition = this.formatInitRootNodePosition(
      position || initRootNodePosition
    )
    node.left = this.formatPosition(
      initRootNodePosition[0],
      this.mindMap.width,
      node.width
    )
    node.top = this.formatPosition(
      initRootNodePosition[1],
      this.mindMap.height,
      node.height
    )
  }

  // When initRootNodePosition isn't the default ['center','center'], compute the root position offset between the current and default configs
  getRootCenterOffset(width, height) {
    // The root node size doesn't affect this offset, so computing it once is enough
    if (this.rootNodeCenterOffset) return this.rootNodeCenterOffset
    let { initRootNodePosition } = this.mindMap.opt
    const { CENTER } = CONSTANTS.INIT_ROOT_NODE_POSITION
    initRootNodePosition = this.formatInitRootNodePosition(initRootNodePosition)
    if (
      initRootNodePosition[0] === CENTER &&
      initRootNodePosition[1] === CENTER
    ) {
      // No need to compute if initRootNodePosition is the default
      this.rootNodeCenterOffset = {
        x: 0,
        y: 0
      }
    } else {
      // Otherwise compute the offset between the current and default configs
      const tmpNode = {
        width: width,
        height: height
      }
      const tmpNode2 = {
        width: width,
        height: height
      }
      this.setNodeCenter(tmpNode, [CENTER, CENTER])
      this.setNodeCenter(tmpNode2)
      this.rootNodeCenterOffset = {
        x: tmpNode2.left - tmpNode.left,
        y: tmpNode2.top - tmpNode.top
      }
    }
    return this.rootNodeCenterOffset
  }

  //  Update a child node property
  updateChildren(children, prop, offset) {
    children.forEach(item => {
      item[prop] += offset
      if (item.children && item.children.length && !item.hasCustomPosition()) {
        // Adapt to custom positions
        this.updateChildren(item.children, prop, offset)
      }
    })
  }

  //  Update multiple child node properties
  updateChildrenPro(children, props) {
    children.forEach(item => {
      Object.keys(props).forEach(prop => {
        item[prop] += props[prop]
      })
      if (item.children && item.children.length && !item.hasCustomPosition()) {
        // Adapt to custom positions
        this.updateChildrenPro(item.children, props)
      }
    })
  }

  //  Recursively compute node width
  getNodeAreaWidth(node, withGeneralization = false) {
    let widthArr = []
    let totalGeneralizationNodeWidth = 0
    let loop = (node, width) => {
      if (withGeneralization && node.checkHasGeneralization()) {
        totalGeneralizationNodeWidth += node._generalizationNodeWidth
      }
      if (node.children.length) {
        width += node.width / 2
        node.children.forEach(item => {
          loop(item, width)
        })
      } else {
        width += node.width
        widthArr.push(width)
      }
    }
    loop(node, 0)
    return Math.max(...widthArr) + totalGeneralizationNodeWidth
  }

  //  Quadratic Bezier curve
  quadraticCurvePath(x1, y1, x2, y2, v = false) {
    let cx, cy
    if (v) {
      cx = x1 + (x2 - x1) * 0.8
      cy = y1 + (y2 - y1) * 0.2
    } else {
      cx = x1 + (x2 - x1) * 0.2
      cy = y1 + (y2 - y1) * 0.8
    }
    return `M ${x1},${y1} Q ${cx},${cy} ${x2},${y2}`
  }

  //  Cubic Bezier curve
  cubicBezierPath(x1, y1, x2, y2, v = false) {
    let cx1, cy1, cx2, cy2
    if (v) {
      cx1 = x1
      cy1 = y1 + (y2 - y1) / 2
      cx2 = x2
      cy2 = cy1
    } else {
      cx1 = x1 + (x2 - x1) / 2
      cy1 = y1
      cx2 = cx1
      cy2 = y2
    }
    return `M ${x1},${y1} C ${cx1},${cy1} ${cx2},${cy2} ${x2},${y2}`
  }

  // Given points a and b, compute the new point b after removing the corner radius
  computeNewPoint(a, b, radius = 0) {
    // Same x coordinate
    if (a[0] === b[0]) {
      // b is below a
      if (b[1] > a[1]) {
        return [b[0], b[1] - radius]
      } else {
        // b is above a
        return [b[0], b[1] + radius]
      }
    } else if (a[1] === b[1]) {
      // Same y coordinate
      // b is right of a
      if (b[0] > a[0]) {
        return [b[0] - radius, b[1]]
      } else {
        return [b[0] + radius, b[1]]
      }
    }
  }

  // Create a polyline path segment
  // The last corner supports rounding
  createFoldLine(list) {
    const { lineRadius } = this.mindMap.themeConfig
    const len = list.length
    let path = ''
    let radiusPath = ''
    if (len >= 3 && lineRadius > 0) {
      const start = list[len - 3]
      const center = list[len - 2]
      const end = list[len - 1]
      // Nothing to do if the three points are collinear
      const isOneLine =
        (start[0].toFixed(0) === center[0].toFixed(0) &&
          center[0].toFixed(0) === end[0].toFixed(0)) ||
        (start[1].toFixed(0) === center[1].toFixed(0) &&
          center[1].toFixed(0) === end[1].toFixed(0))
      if (!isOneLine) {
        const cStart = this.computeNewPoint(start, center, lineRadius)
        const cEnd = this.computeNewPoint(end, center, lineRadius)
        radiusPath = `Q ${center[0]},${center[1]} ${cEnd[0]},${cEnd[1]}`
        list.splice(len - 2, 1, cStart, radiusPath)
      }
    }
    list.forEach((item, index) => {
      if (typeof item === 'string') {
        path += item
      } else {
        const [x, y] = item
        if (index === 0) {
          path += `M ${x},${y}`
        } else {
          path += `L ${x},${y}`
        }
      }
    })
    return path
  }

  //   Get the node's marginX
  getMarginX(layerIndex) {
    const { themeConfig, opt } = this.mindMap
    const { second, node } = themeConfig
    const hoverRectPadding = opt.hoverRectPadding * 2
    return layerIndex === 1
      ? second.marginX + hoverRectPadding
      : node.marginX + hoverRectPadding
  }

  //  Get the node's marginY
  getMarginY(layerIndex) {
    const { themeConfig, opt } = this.mindMap
    const { second, node } = themeConfig
    const hoverRectPadding = opt.hoverRectPadding * 2
    return layerIndex === 1
      ? second.marginY + hoverRectPadding
      : node.marginY + hoverRectPadding
  }

  //  Get the node's width including summaries
  getNodeWidthWithGeneralization(node) {
    return Math.max(
      node.width,
      node.checkHasGeneralization() ? node._generalizationNodeWidth : 0
    )
  }

  //  Get the node's height including summaries
  getNodeHeightWithGeneralization(node) {
    return Math.max(
      node.height,
      node.checkHasGeneralization() ? node._generalizationNodeHeight : 0
    )
  }

  //  Get the node's bounds
  /**
   * dir: growth direction, h (horizontal) or v (vertical)
   * isLeft: whether it grows to the left
   */
  getNodeBoundaries(node, dir) {
    let { generalizationLineMargin, generalizationNodeMargin } =
      this.mindMap.themeConfig
    let walk = root => {
      let _left = Infinity
      let _right = -Infinity
      let _top = Infinity
      let _bottom = -Infinity
      if (root.children && root.children.length > 0) {
        root.children.forEach(child => {
          let { left, right, top, bottom } = walk(child)
          // Width of the summary content
          let generalizationWidth =
            child.checkHasGeneralization() && child.getData('expand')
              ? child._generalizationNodeWidth + generalizationNodeMargin
              : 0
          // Height of the summary content
          let generalizationHeight =
            child.checkHasGeneralization() && child.getData('expand')
              ? child._generalizationNodeHeight + generalizationNodeMargin
              : 0
          if (left - (dir === 'h' ? generalizationWidth : 0) < _left) {
            _left = left - (dir === 'h' ? generalizationWidth : 0)
          }
          if (right + (dir === 'h' ? generalizationWidth : 0) > _right) {
            _right = right + (dir === 'h' ? generalizationWidth : 0)
          }
          if (top < _top) {
            _top = top
          }
          if (bottom + (dir === 'v' ? generalizationHeight : 0) > _bottom) {
            _bottom = bottom + (dir === 'v' ? generalizationHeight : 0)
          }
        })
      }
      let cur = {
        left: root.left,
        right: root.left + root.width,
        top: root.top,
        bottom: root.top + root.height
      }
      return {
        left: cur.left < _left ? cur.left : _left,
        right: cur.right > _right ? cur.right : _right,
        top: cur.top < _top ? cur.top : _top,
        bottom: cur.bottom > _bottom ? cur.bottom : _bottom
      }
    }
    let { left, right, top, bottom } = walk(node)
    return {
      left,
      right,
      top,
      bottom,
      generalizationLineMargin,
      generalizationNodeMargin
    }
  }

  // Get the bounds of the child nodes in the given index range
  getChildrenBoundaries(node, dir, startIndex = 0, endIndex) {
    let { generalizationLineMargin, generalizationNodeMargin } =
      this.mindMap.themeConfig
    const children = node.children.slice(startIndex, endIndex + 1)
    let left = Infinity
    let right = -Infinity
    let top = Infinity
    let bottom = -Infinity
    children.forEach(item => {
      const cur = this.getNodeBoundaries(item, dir)
      left = cur.left < left ? cur.left : left
      right = cur.right > right ? cur.right : right
      top = cur.top < top ? cur.top : top
      bottom = cur.bottom > bottom ? cur.bottom : bottom
    })
    return {
      left,
      right,
      top,
      bottom,
      generalizationLineMargin,
      generalizationNodeMargin
    }
  }

  // Get the render bounds of a node summary
  getNodeGeneralizationRenderBoundaries(item, dir) {
    let res = null
    // Range
    if (item.range) {
      res = this.getChildrenBoundaries(
        item.node,
        dir,
        item.range[0],
        item.range[1]
      )
    } else {
      // Whole-node summary
      res = this.getNodeBoundaries(item.node, dir)
    }
    return res
  }

  // Get how many child nodes actually exist
  getNodeActChildrenLength(node) {
    return node.nodeData.children && node.nodeData.children.length
  }

  // Set line style
  setLineStyle(style, line, path, childNode) {
    line.plot(this.transformPath(path))
    style && style(line, childNode, true)
  }

  // Transform the path, e.g. into a special line style
  transformPath(path) {
    const { customTransformNodeLinePath } = this.mindMap.opt
    if (customTransformNodeLinePath) {
      return customTransformNodeLinePath(path)
    } else {
      return path
    }
  }
}

export default Base
