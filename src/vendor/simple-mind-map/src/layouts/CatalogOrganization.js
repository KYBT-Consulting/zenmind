import Base from './Base'
import { walk, asyncRun, getNodeIndexInNodeList } from '../utils'

//  Catalog organization layout
class CatalogOrganization extends Base {
  //  Constructor
  constructor(opt = {}) {
    super(opt)
  }

  //  Layout
  doLayout(callback) {
    let task = [
      () => {
        this.computedBaseValue()
      },
      () => {
        this.computedLeftTopValue()
      },
      () => {
        this.adjustLeftTopValue()
      },
      () => {
        callback(this.root)
      }
    ]
    asyncRun(task)
  }

  //  Traverse the data to compute node left, width and height
  computedBaseValue() {
    walk(
      this.renderer.renderTree,
      null,
      (cur, parent, isRoot, layerIndex, index, ancestors) => {
        let newNode = this.createNode(cur, parent, isRoot, layerIndex, index, ancestors)
        // Position the root node at the canvas center
        if (isRoot) {
          this.setNodeCenter(newNode)
        } else {
          // Non-root node
          if (parent._node.isRoot) {
            newNode.top =
              parent._node.top +
              parent._node.height +
              this.getMarginX(layerIndex)
          }
        }
        if (!cur.data.expand) {
          return true
        }
      },
      (cur, parent, isRoot, layerIndex) => {
        if (isRoot) {
          let len = cur.data.expand === false ? 0 : cur._node.children.length
          cur._node.childrenAreaWidth = len
            ? cur._node.children.reduce((h, item) => {
                return h + item.width
              }, 0) +
              (len + 1) * this.getMarginX(layerIndex + 1)
            : 0
        }
      },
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
        if (node.getData('expand') && node.children && node.children.length) {
          let marginX = this.getMarginX(layerIndex + 1)
          let marginY = this.getMarginY(layerIndex + 1)
          if (isRoot) {
            let left = node.left + node.width / 2 - node.childrenAreaWidth / 2
            let totalLeft = left + marginX
            node.children.forEach(cur => {
              cur.left = totalLeft
              totalLeft += cur.width + marginX
            })
          } else {
            let totalTop =
              node.top +
              this.getNodeHeightWithGeneralization(node) +
              marginY +
              (this.getNodeActChildrenLength(node) > 0 ? node.expandBtnSize : 0)
            node.children.forEach(cur => {
              cur.left = node.left + node.width * 0.5
              cur.top = totalTop
              totalTop +=
                this.getNodeHeightWithGeneralization(cur) +
                marginY +
                (this.getNodeActChildrenLength(cur) > 0 ? cur.expandBtnSize : 0)
            })
          }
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
        // Adjust left
        if (parent && parent.isRoot) {
          let areaWidth = this.getNodeAreaWidth(node, true)
          let difference = areaWidth - node.width
          if (difference > 0) {
            this.updateBrothersLeft(node, difference)
          }
        }
        // Adjust top
        let len = node.children.length
        if (parent && !parent.isRoot && len > 0) {
          let marginY = this.getMarginY(layerIndex + 1)
          let totalHeight =
            node.children.reduce((h, item) => {
              return (
                h +
                this.getNodeHeightWithGeneralization(item) +
                (this.getNodeActChildrenLength(item) > 0
                  ? item.expandBtnSize
                  : 0)
              )
            }, 0) +
            len * marginY
          this.updateBrothersTop(node, totalHeight)
        }
      },
      (node, parent, isRoot) => {
        if (isRoot) {
          let { right, left } = this.getNodeBoundaries(node, 'h')
          let childrenWidth = right - left
          let offset = node.left - left - (childrenWidth - node.width) / 2
          this.updateChildren(node.children, 'left', offset)
        }
      },
      true
    )
  }

  //  Adjust siblings' left
  updateBrothersLeft(node, addWidth) {
    if (node.parent) {
      let childrenList = node.parent.children
      let index = getNodeIndexInNodeList(node, childrenList)
      childrenList.forEach((item, _index) => {
        if (item.hasCustomPosition() || _index <= index) {
          // Adapt to custom positions
          return
        }
        item.left += addWidth
        // Update child node positions too
        if (item.children && item.children.length) {
          this.updateChildren(item.children, 'left', addWidth)
        }
      })
      // Update the parent node's position
      this.updateBrothersLeft(node.parent, addWidth)
    }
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
      this.updateBrothersTop(node.parent, addHeight)
    }
  }

  //  Draw lines connecting this node to its children
  renderLine(node, lines, style) {
    if (node.children.length <= 0) {
      return []
    }
    let { left, top, width, height, expandBtnSize } = node
    const { alwaysShowExpandBtn, notShowExpandBtn } = this.mindMap.opt
    if (!alwaysShowExpandBtn || notShowExpandBtn) {
      expandBtnSize = 0
    }
    let len = node.children.length
    let marginX = this.getMarginX(node.layerIndex + 1)
    if (node.isRoot) {
      // Root node
      let x1 = left + width / 2
      let y1 = top + height
      let s1 = marginX * 0.7
      let minx = Infinity
      let maxx = -Infinity
      node.children.forEach((item, index) => {
        let x2 = item.left + item.width / 2
        let y2 = item.top
        if (x2 < minx) {
          minx = x2
        }
        if (x2 > maxx) {
          maxx = x2
        }
        // Nodes using the underline style need the underline rendered separately
        let nodeUseLineStylePath = this.mindMap.themeConfig.nodeUseLineStyle
          ? ` L ${item.left},${y2} L ${item.left + item.width},${y2}`
          : ''
        let path =
          `M ${x2},${y1 + s1} L ${x2},${y1 + s1 > y2 ? y2 + item.height : y2}` +
          nodeUseLineStylePath
        // Vertical line
        this.setLineStyle(style, lines[index], path, item)
      })
      minx = Math.min(minx, x1)
      maxx = Math.max(maxx, x1)
      // Parent node's vertical line
      let line1 = this.lineDraw.path()
      node.style.line(line1)
      line1.plot(this.transformPath(`M ${x1},${y1} L ${x1},${y1 + s1}`))
      node._lines.push(line1)
      style && style(line1, node)
      // Horizontal line
      if (len > 0) {
        let lin2 = this.lineDraw.path()
        node.style.line(lin2)
        lin2.plot(this.transformPath(`M ${minx},${y1 + s1} L ${maxx},${y1 + s1}`))
        node._lines.push(lin2)
        style && style(lin2, node)
      }
    } else {
      // Non-root node
      let y1 = top + height
      let maxy = -Infinity
      let x2 = node.left + node.width * 0.3
      node.children.forEach((item, index) => {
        // The following handles various positions to support custom positions
        let y2 = item.top + item.height / 2
        if (y2 > maxy) {
          maxy = y2
        }
        // Horizontal line
        let path = ''
        let _left = item.left
        let _isLeft = item.left + item.width < x2
        let _isXCenter = false
        if (_isLeft) {
          // Horizontally left of the parent node
          _left = item.left + item.width
        } else if (item.left < x2 && item.left + item.width > x2) {
          // Horizontally between parent nodes
          _isXCenter = true
          y2 = item.top
          maxy = y2
        }
        if (y2 > top && y2 < y1) {
          // Custom position: vertically between parent nodes
          path = `M ${
            _isLeft ? node.left : node.left + node.width
          },${y2} L ${_left},${y2}`
        } else if (y2 < y1) {
          // Custom position: vertically above the parent node
          if (_isXCenter) {
            y2 = item.top + item.height
            _left = x2
          }
          path = `M ${x2},${top} L ${x2},${y2} L ${_left},${y2}`
        } else {
          if (_isXCenter) {
            _left = x2
          }
          path = `M ${x2},${y2} L ${_left},${y2}`
        }
        // Nodes using the underline style need the underline rendered separately
        let nodeUseLineStylePath = this.mindMap.themeConfig.nodeUseLineStyle
          ? ` L ${_left},${y2 - item.height / 2} L ${_left},${
              y2 + item.height / 2
            }`
          : ''
        path += nodeUseLineStylePath
        this.setLineStyle(style, lines[index], path, item)
      })
      // Vertical line
      if (len > 0) {
        let lin2 = this.lineDraw.path()
        expandBtnSize = len > 0 ? expandBtnSize : 0
        node.style.line(lin2)
        if (maxy < y1 + expandBtnSize) {
          lin2.hide()
        } else {
          lin2.plot(
            this.transformPath(`M ${x2},${y1 + expandBtnSize} L ${x2},${maxy}`)
          )
          lin2.show()
        }
        node._lines.push(lin2)
        style && style(lin2, node)
      }
    }
  }

  //  Render buttons
  renderExpandBtn(node, btn) {
    let { width, height, expandBtnSize, isRoot } = node
    if (!isRoot) {
      let { translateX, translateY } = btn.transform()
      btn.translate(
        width * 0.3 - expandBtnSize / 2 - translateX,
        height + expandBtnSize / 2 - translateY
      )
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
    rect.size(width, expandBtnSize).x(0).y(height)
  }
}

export default CatalogOrganization
