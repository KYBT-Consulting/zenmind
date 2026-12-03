import Base from './Base'
import { walk, asyncRun, getNodeIndexInNodeList } from '../utils'
import { CONSTANTS } from '../constants/constant'

//  Timeline layout
class Timeline extends Base {
  //  Constructor
  constructor(opt = {}, layout) {
    super(opt)
    this.layout = layout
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

  //  Traverse data to create nodes, compute the root position and the top of the root's children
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
          // Timeline 2 alternates sides
          if (this.layout === CONSTANTS.LAYOUT.TIMELINE2) {
            // Third-level and deeper nodes follow their parent
            if (parent._node.dir) {
              newNode.dir = parent._node.dir
            } else {
              // Node growth direction
              newNode.dir =
                index % 2 === 0
                  ? CONSTANTS.LAYOUT_GROW_DIR.BOTTOM
                  : CONSTANTS.LAYOUT_GROW_DIR.TOP
            }
          } else {
            newNode.dir = ''
          }
          if (parent._node.isRoot) {
            newNode.top =
              parent._node.top +
              (cur._node.height > parent._node.height
                ? -(cur._node.height - parent._node.height) / 2
                : (parent._node.height - cur._node.height) / 2)
          }
        }
        if (!cur.data.expand) {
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
      (node, parent, isRoot, layerIndex, index) => {
        if (node.getData('expand') && node.children && node.children.length) {
          let marginX = this.getMarginX(layerIndex + 1)
          let marginY = this.getMarginY(layerIndex + 1)
          if (isRoot) {
            let left = node.left + node.width
            let totalLeft = left + marginX
            node.children.forEach(cur => {
              cur.left = totalLeft
              totalLeft += cur.width + marginX
            })
          } else {
            let totalTop =
              node.top +
              node.height +
              marginY +
              (this.getNodeActChildrenLength(node) > 0 ? node.expandBtnSize : 0)
            node.children.forEach(cur => {
              cur.left = node.left + node.width * 0.5
              cur.top = totalTop
              totalTop +=
                cur.height +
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
        if (node.isRoot) {
          this.updateBrothersLeft(node)
        }
        // Adjust top
        let len = node.children.length
        if (parent && !parent.isRoot && len > 0) {
          let marginY = this.getMarginY(layerIndex + 1)
          let totalHeight =
            node.children.reduce((h, item) => {
              return (
                h +
                item.height +
                (this.getNodeActChildrenLength(item) > 0
                  ? item.expandBtnSize
                  : 0)
              )
            }, 0) +
            len * marginY
          this.updateBrothersTop(node, totalHeight)
        }
      },
      (node, parent, isRoot, layerIndex) => {
        if (
          parent &&
          parent.isRoot &&
          node.dir === CONSTANTS.LAYOUT_GROW_DIR.TOP
        ) {
          // Traverse the children of second-level nodes
          node.children.forEach(item => {
            let totalHeight = this.getNodeAreaHeight(item)
            let _top = item.top
            item.top =
              node.top - (item.top - node.top) - totalHeight + node.height
            this.updateChildren(item.children, 'top', item.top - _top)
          })
        }
      },
      true
    )
  }

  //  Recursively compute node width
  getNodeAreaHeight(node) {
    let totalHeight = 0
    let loop = node => {
      totalHeight +=
        node.height +
        (this.getNodeActChildrenLength(node) > 0 ? node.expandBtnSize : 0) +
        this.getMarginY(node.layerIndex)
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
      // let areaWidth = this.getNodeAreaWidth(item)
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
    if (node.isRoot) {
      // Current node is the root
      let prevBother = node
      // The root's children are arranged on the same horizontal line as the root
      node.children.forEach((item, index) => {
        let x1 = prevBother.left + prevBother.width
        let x2 = item.left
        let y = node.top + node.height / 2
        let path = `M ${x1},${y} L ${x2},${y}`
        this.setLineStyle(style, lines[index], path, item)
        prevBother = item
      })
    } else {
      // Current node is not the root
      let maxy = -Infinity
      let miny = Infinity
      let x = node.left + node.width * 0.3
      node.children.forEach((item, index) => {
        let y = item.top + item.height / 2
        if (y > maxy) {
          maxy = y
        }
        if (y < miny) {
          miny = y
        }
        // Horizontal line
        let path = `M ${x},${y} L ${item.left},${y}`
        this.setLineStyle(style, lines[index], path, item)
      })
      // Vertical line
      if (len > 0) {
        let line = this.lineDraw.path()
        expandBtnSize = len > 0 ? expandBtnSize : 0
        if (
          node.parent &&
          node.parent.isRoot &&
          node.dir === CONSTANTS.LAYOUT_GROW_DIR.TOP
        ) {
          line.plot(this.transformPath(`M ${x},${top} L ${x},${miny}`))
        } else {
          line.plot(
            this.transformPath(
              `M ${x},${top + height + expandBtnSize} L ${x},${maxy}`
            )
          )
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
      if (
        node.parent &&
        node.parent.isRoot &&
        node.dir === CONSTANTS.LAYOUT_GROW_DIR.TOP
      ) {
        btn.translate(
          width * 0.3 - expandBtnSize / 2 - translateX,
          -expandBtnSize / 2 - translateY
        )
      } else {
        btn.translate(
          width * 0.3 - expandBtnSize / 2 - translateX,
          height + expandBtnSize / 2 - translateY
        )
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
    if (this.layout === CONSTANTS.LAYOUT.TIMELINE) {
      rect.size(width, expandBtnSize).x(0).y(height)
    } else {
      let dir = ''
      if (node.dir === CONSTANTS.LAYOUT_GROW_DIR.TOP) {
        dir =
          node.layerIndex === 1
            ? CONSTANTS.LAYOUT_GROW_DIR.TOP
            : CONSTANTS.LAYOUT_GROW_DIR.BOTTOM
      } else {
        dir = CONSTANTS.LAYOUT_GROW_DIR.BOTTOM
      }
      if (dir === CONSTANTS.LAYOUT_GROW_DIR.TOP) {
        rect.size(width, expandBtnSize).x(0).y(-expandBtnSize)
      } else {
        rect.size(width, expandBtnSize).x(0).y(height)
      }
    }
  }
}

export default Timeline
