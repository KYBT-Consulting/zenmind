import Base from './Base'
import { walk, asyncRun, degToRad, getNodeIndexInNodeList } from '../utils'
import { CONSTANTS } from '../constants/constant'
import utils from './fishboneUtils'
import { SVG } from '@svgdotjs/svg.js'
import { shapeStyleProps } from '../core/render/node/Style'

//  Fishbone layout
class Fishbone extends Base {
  //  Constructor
  constructor(opt = {}, layout) {
    super(opt)
    this.layout = layout
    this.indent = 0.3
    this.childIndent = 0.5
    this.fishTail = null
    this.maxx = 0
    this.headRatio = 1
    this.tailRatio = 0.6
    this.paddingXRatio = 0.3
    this.fishHeadPathStr =
      'M4,181 C4,181, 0,177, 4,173 Q 96.09523809523809,0, 288.2857142857143,0 L 288.2857142857143,354 Q 48.047619047619044,354, 8,218.18367346938777 C8,218.18367346938777, 6,214.18367346938777, 8,214.18367346938777 L 41.183673469387756,214.18367346938777 Z'
    this.fishTailPathStr =
      'M 606.9342905223708 0 Q 713.1342905223709 -177 819.3342905223708 -177 L 766.2342905223709 0 L 819.3342905223708 177 Q 713.1342905223709 177 606.9342905223708 0 z'
    this.bindEvent()
    this.extendShape()
    this.beforeChange = this.beforeChange.bind(this)
  }

  // Whether to remove all node lines on re-render
  // The fish-tail fishbone renders extra lines that can't be removed selectively, so remove all and recreate
  nodeIsRemoveAllLines(node) {
    return node.isRoot || node.layerIndex === 1
  }

  // Whether this is a fishbone with a fish head and tail
  isFishbone2() {
    return this.layout === CONSTANTS.LAYOUT.FISHBONE2
  }

  bindEvent() {
    if (!this.isFishbone2()) return
    this.onCheckUpdateFishTail = this.onCheckUpdateFishTail.bind(this)
    this.mindMap.on('afterExecCommand', this.onCheckUpdateFishTail)
  }

  unBindEvent() {
    this.mindMap.off('afterExecCommand', this.onCheckUpdateFishTail)
  }

  // Extend node shapes
  extendShape() {
    if (!this.isFishbone2()) return
    // Extend the fish head shape
    this.mindMap.addShape({
      name: 'fishHead',
      createShape: node => {
        const rect = SVG(`<path d="${this.fishHeadPathStr}"></path>`)
        const { width, height } = node.shapeInstance.getNodeSize()
        rect.size(width, height)
        return rect
      },
      getPadding: ({ width, height, paddingX, paddingY }) => {
        width += paddingX * 2
        height += paddingY * 2
        let shapePaddingX = this.paddingXRatio * width
        let shapePaddingY = 0
        width += shapePaddingX * 2
        const newHeight = width / this.headRatio
        shapePaddingY = (newHeight - height) / 2
        return {
          paddingX: shapePaddingX,
          paddingY: shapePaddingY
        }
      }
    })
  }

  //  Layout
  doLayout(callback) {
    let task = [
      () => {
        this.computedBaseValue()
        this.addFishTail()
      },
      () => {
        this.computedLeftTopValue()
      },
      () => {
        this.adjustLeftTopValue()
        this.updateFishTailPosition()
      },
      () => {
        callback(this.root)
      }
    ]
    asyncRun(task)
  }

  // Create fish tail
  addFishTail() {
    if (!this.isFishbone2()) return
    const exist = this.mindMap.lineDraw.findOne('.smm-layout-fishbone-tail')
    if (!exist) {
      this.fishTail = SVG(`<path d="${this.fishTailPathStr}"></path>`)
      this.fishTail.addClass('smm-layout-fishbone-tail')
    } else {
      this.fishTail = exist
    }
    const tailHeight = this.root.height
    const tailWidth = tailHeight * this.tailRatio
    this.fishTail.size(tailWidth, tailHeight)
    this.styleFishTail()
    this.mindMap.lineDraw.add(this.fishTail)
  }

  // If the root node's shape style changed, update the fish tail too
  onCheckUpdateFishTail(name, node, data) {
    if (name === 'SET_NODE_DATA') {
      let hasShapeProp = false
      Object.keys(data).forEach(key => {
        if (shapeStyleProps.includes(key)) {
          hasShapeProp = true
        }
      })
      if (hasShapeProp) {
        this.styleFishTail()
      }
    }
  }

  styleFishTail() {
    this.root.style.shape(this.fishTail)
  }

  // Remove fish tail
  removeFishTail() {
    const exist = this.mindMap.lineDraw.findOne('.smm-layout-fishbone-tail')
    if (exist) {
      exist.remove()
    }
  }

  // Update fish tail shape position
  updateFishTailPosition() {
    if (!this.isFishbone2()) return
    this.fishTail.x(this.maxx).cy(this.root.top + this.root.height / 2)
  }

  //  Traverse data to create nodes, compute the root position and the top of the root's children
  computedBaseValue() {
    walk(
      this.renderer.renderTree,
      null,
      (node, parent, isRoot, layerIndex, index, ancestors) => {
        if (isRoot && this.isFishbone2()) {
          // Force the root node's shape to the fish head
          node.data.shape = 'fishHead'
        }
        // Create node
        let newNode = this.createNode(
          node,
          parent,
          isRoot,
          layerIndex,
          index,
          ancestors
        )
        // Position the root node at the canvas center
        if (isRoot) {
          this.setNodeCenter(newNode)
        } else {
          // Non-root node
          // Third-level and deeper nodes follow their parent's direction
          if (parent._node.dir) {
            newNode.dir = parent._node.dir
          } else {
            // Node growth direction
            newNode.dir =
              index % 2 === 0
                ? CONSTANTS.LAYOUT_GROW_DIR.TOP
                : CONSTANTS.LAYOUT_GROW_DIR.BOTTOM
          }
          // Compute the top of second-level nodes
          if (parent._node.isRoot) {
            let marginY = this.getMarginY(layerIndex)
            // With a fish head and tail the root is taller, so second-level nodes move slightly toward the middle
            const topOffset = this.isFishbone2() ? parent._node.height / 4 : 0
            if (this.checkIsTop(newNode)) {
              newNode.top =
                parent._node.top - newNode.height - marginY + topOffset
            } else {
              newNode.top =
                parent._node.top + parent._node.height + marginY - topOffset
            }
          }
        }
        if (!node.data.expand) {
          return true
        }
      },
      null,
      true,
      0
    )
  }

  //  Traverse the node tree to compute node left and top
  computedLeftTopValue() {
    walk(
      this.root,
      null,
      (node, parent, isRoot, layerIndex) => {
        if (node.isRoot) {
          let marginX = this.getMarginX(layerIndex + 1)
          const heightOffsetRatio = this.isFishbone2() ? 2 : 1
          let topTotalLeft =
            node.left + node.width + node.height / heightOffsetRatio + marginX
          let bottomTotalLeft =
            node.left + node.width + node.height / heightOffsetRatio + marginX
          node.children.forEach(item => {
            if (this.checkIsTop(item)) {
              item.left = topTotalLeft
              topTotalLeft += item.width + marginX
            } else {
              item.left = bottomTotalLeft + 20
              bottomTotalLeft += item.width + marginX
            }
          })
        }
        let params = { layerIndex, node, ctx: this }
        if (this.checkIsTop(node)) {
          utils.top.computedLeftTopValue(params)
        } else {
          utils.bottom.computedLeftTopValue(params)
        }
      },
      null,
      true
    )
  }

  //  Adjust node left and top
  adjustLeftTopValue() {
    walk(
      this.root,
      null,
      (node, parent, isRoot, layerIndex) => {
        if (!node.getData('expand')) {
          return
        }
        let params = { node, parent, layerIndex, ctx: this }
        if (this.checkIsTop(node)) {
          utils.top.adjustLeftTopValueBefore(params)
        } else {
          utils.bottom.adjustLeftTopValueBefore(params)
        }
      },
      (node, parent) => {
        let params = { parent, node, ctx: this }
        if (this.checkIsTop(node)) {
          utils.top.adjustLeftTopValueAfter(params)
        } else {
          utils.bottom.adjustLeftTopValueAfter(params)
        }
        // Adjust the left of second-level nodes' children
        if (node.isRoot) {
          let topTotalLeft = 0
          let bottomTotalLeft = 0
          let maxx = -Infinity
          node.children.forEach(item => {
            if (this.checkIsTop(item)) {
              item.left += topTotalLeft
              this.updateChildren(item.children, 'left', topTotalLeft)
              let { left, right } = this.getNodeBoundaries(item, 'h')
              if (right > maxx) {
                maxx = right
              }
              topTotalLeft += right - left
            } else {
              item.left += bottomTotalLeft
              this.updateChildren(item.children, 'left', bottomTotalLeft)
              let { left, right } = this.getNodeBoundaries(item, 'h')
              if (right > maxx) {
                maxx = right
              }
              bottomTotalLeft += right - left
            }
          })
          this.maxx = maxx
        }
      },
      true
    )
  }

  //  Recursively compute node width
  getNodeAreaHeight(node) {
    let totalHeight = 0
    let loop = node => {
      let marginY = this.getMarginY(node.layerIndex)
      totalHeight +=
        node.height +
        (this.getNodeActChildrenLength(node) > 0 ? node.expandBtnSize : 0) +
        marginY
      if (node.children.length) {
        node.children.forEach(item => {
          loop(item)
        })
      }
    }
    loop(node)
    return totalHeight
  }

  //  Adjust siblings' left
  updateBrothersLeft(node) {
    let childrenList = node.children
    let totalAddWidth = 0
    childrenList.forEach(item => {
      item.left += totalAddWidth
      if (item.children && item.children.length) {
        this.updateChildren(item.children, 'left', totalAddWidth)
      }
      let { left, right } = this.getNodeBoundaries(item, 'h')
      let areaWidth = right - left
      let difference = areaWidth - item.width
      if (difference > 0) {
        totalAddWidth += difference
      }
    })
  }

  //  Adjust siblings' top
  updateBrothersTop(node, addHeight) {
    if (node.parent && !node.parent.isRoot) {
      let childrenList = node.parent.children
      let index = getNodeIndexInNodeList(node, childrenList)
      childrenList.forEach((item, _index) => {
        if (item.hasCustomPosition()) {
          // Adapt to custom positions
          return
        }
        let _offset = 0
        // Move the nodes below downward
        if (_index > index) {
          _offset = addHeight
        }
        item.top += _offset
        // Update child node positions too
        if (item.children && item.children.length) {
          this.updateChildren(item.children, 'top', _offset)
        }
      })
      // Update the parent node's position
      if (this.checkIsTop(node)) {
        this.updateBrothersTop(node.parent, addHeight)
      } else {
        this.updateBrothersTop(
          node.parent,
          node.layerIndex === 3 ? 0 : addHeight
        )
      }
    }
  }

  // Check whether the node is an upper node
  checkIsTop(node) {
    return node.dir === CONSTANTS.LAYOUT_GROW_DIR.TOP
  }

  //  Draw lines connecting this node to its children
  renderLine(node, lines, style) {
    if (node.layerIndex !== 1 && node.children.length <= 0) {
      return []
    }
    let { top, height, expandBtnSize } = node
    const { alwaysShowExpandBtn, notShowExpandBtn } = this.mindMap.opt
    if (!alwaysShowExpandBtn || notShowExpandBtn) {
      expandBtnSize = 0
    }
    let len = node.children.length
    if (node.isRoot) {
      // Current node is the root
      // The root's children are arranged on the same horizontal line as the root
      let maxx = -Infinity
      node.children.forEach(item => {
        if (item.left > maxx) {
          maxx = item.left
        }
        // Line from the horizontal segment to second-level nodes
        let marginY = this.getMarginY(item.layerIndex)
        let nodeLineX = item.left
        let offset =
          node.height / 2 + marginY - (this.isFishbone2() ? node.height / 4 : 0)
        let offsetX = offset / Math.tan(degToRad(this.mindMap.opt.fishboneDeg))
        let line = this.lineDraw.path()
        if (this.checkIsTop(item)) {
          line.plot(
            this.transformPath(
              `M ${nodeLineX - offsetX},${item.top + item.height + offset} L ${
                item.left
              },${item.top + item.height}`
            )
          )
        } else {
          line.plot(
            this.transformPath(
              `M ${nodeLineX - offsetX},${item.top - offset} L ${nodeLineX},${
                item.top
              }`
            )
          )
        }
        node.style.line(line)
        node._lines.push(line)
        style && style(line, node)
      })
      // Horizontal line from the root node
      let nodeHalfTop = node.top + node.height / 2
      let offset = node.height / 2 + this.getMarginY(node.layerIndex + 1)
      let line = this.lineDraw.path()
      const lineEndX = this.isFishbone2()
        ? this.maxx
        : maxx - offset / Math.tan(degToRad(this.mindMap.opt.fishboneDeg))
      line.plot(
        this.transformPath(
          `M ${
            node.left + node.width
          },${nodeHalfTop} L ${lineEndX},${nodeHalfTop}`
        )
      )
      node.style.line(line)
      node._lines.push(line)
      style && style(line, node)
    } else {
      // Current node is not the root
      let maxy = -Infinity
      let miny = Infinity
      let maxx = -Infinity
      let x = node.left + node.width * this.indent
      node.children.forEach((item, index) => {
        if (item.left > maxx) {
          maxx = item.left
        }
        let y = item.top + item.height / 2
        if (y > maxy) {
          maxy = y
        }
        if (y < miny) {
          miny = y
        }
        // Horizontal line
        if (node.layerIndex > 1) {
          let path = `M ${x},${y} L ${item.left},${y}`
          this.setLineStyle(style, lines[index], path, item)
        }
      })
      // Diagonal line
      if (len >= 0) {
        let line = this.lineDraw.path()
        expandBtnSize = len > 0 ? expandBtnSize : 0
        let lineLength = maxx - node.left - node.width * this.indent
        lineLength = Math.max(lineLength, 0)
        let params = {
          node,
          line,
          top,
          x,
          lineLength,
          height,
          expandBtnSize,
          maxy,
          miny,
          ctx: this
        }
        if (this.checkIsTop(node)) {
          utils.top.renderLine(params)
        } else {
          utils.bottom.renderLine(params)
        }
        node.style.line(line)
        node._lines.push(line)
        style && style(line, node)
      }
    }
  }

  //  Render buttons
  renderExpandBtn(node, btn) {
    let { width, height, expandBtnSize, isRoot } = node
    if (!isRoot) {
      let { translateX, translateY } = btn.transform()
      let params = {
        node,
        btn,
        expandBtnSize,
        translateX,
        translateY,
        width,
        height
      }
      if (this.checkIsTop(node)) {
        utils.top.renderExpandBtn(params)
      } else {
        utils.bottom.renderExpandBtn(params)
      }
    }
  }

  //  Create summary node
  renderGeneralization(list) {
    list.forEach(item => {
      let {
        top,
        bottom,
        right,
        generalizationLineMargin,
        generalizationNodeMargin
      } = this.getNodeGeneralizationRenderBoundaries(item, 'h')
      let x1 = right + generalizationLineMargin
      let y1 = top
      let x2 = right + generalizationLineMargin
      let y2 = bottom
      let cx = x1 + 20
      let cy = y1 + (y2 - y1) / 2
      let path = `M ${x1},${y1} Q ${cx},${cy} ${x2},${y2}`
      item.generalizationLine.plot(this.transformPath(path))
      item.generalizationNode.left = right + generalizationNodeMargin
      item.generalizationNode.top =
        top + (bottom - top - item.generalizationNode.height) / 2
    })
  }

  // Render the hidden placeholder element for the expand/collapse button
  renderExpandBtnRect(rect, expandBtnSize, width, height, node) {
    let dir = ''
    if (node.dir === CONSTANTS.LAYOUT_GROW_DIR.TOP) {
      dir =
        node.layerIndex === 1
          ? CONSTANTS.LAYOUT_GROW_DIR.TOP
          : CONSTANTS.LAYOUT_GROW_DIR.BOTTOM
    } else {
      dir =
        node.layerIndex === 1
          ? CONSTANTS.LAYOUT_GROW_DIR.BOTTOM
          : CONSTANTS.LAYOUT_GROW_DIR.TOP
    }
    if (dir === CONSTANTS.LAYOUT_GROW_DIR.TOP) {
      rect.size(width, expandBtnSize).x(0).y(-expandBtnSize)
    } else {
      rect.size(width, expandBtnSize).x(0).y(height)
    }
  }

  // Handling when switching to another layout
  beforeChange() {
    // Remove fish tail
    if (!this.isFishbone2()) return
    this.root.nodeData.data.shape = CONSTANTS.SHAPE.RECTANGLE
    this.removeFishTail()
    this.unBindEvent()
    this.mindMap.removeShape('fishHead')
  }
}

export default Fishbone
