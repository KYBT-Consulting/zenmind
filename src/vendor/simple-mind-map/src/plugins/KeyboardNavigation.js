import { bfsWalk } from '../utils'
import { CONSTANTS } from '../constants/constant'

//  Keyboard navigation plugin
class KeyboardNavigation {
  //  Constructor
  constructor(opt) {
    this.opt = opt
    this.mindMap = opt.mindMap

    this.addShortcut()
  }

  addShortcut() {
    this.onLeftKeyUp = this.onLeftKeyUp.bind(this)
    this.onUpKeyUp = this.onUpKeyUp.bind(this)
    this.onRightKeyUp = this.onRightKeyUp.bind(this)
    this.onDownKeyUp = this.onDownKeyUp.bind(this)

    this.mindMap.keyCommand.addShortcut(
      CONSTANTS.KEY_DIR.LEFT,
      this.onLeftKeyUp
    )
    this.mindMap.keyCommand.addShortcut(CONSTANTS.KEY_DIR.UP, this.onUpKeyUp)
    this.mindMap.keyCommand.addShortcut(
      CONSTANTS.KEY_DIR.RIGHT,
      this.onRightKeyUp
    )
    this.mindMap.keyCommand.addShortcut(
      CONSTANTS.KEY_DIR.DOWN,
      this.onDownKeyUp
    )
  }

  removeShortcut() {
    this.mindMap.keyCommand.removeShortcut(
      CONSTANTS.KEY_DIR.LEFT,
      this.onLeftKeyUp
    )
    this.mindMap.keyCommand.removeShortcut(CONSTANTS.KEY_DIR.UP, this.onUpKeyUp)
    this.mindMap.keyCommand.removeShortcut(
      CONSTANTS.KEY_DIR.RIGHT,
      this.onRightKeyUp
    )
    this.mindMap.keyCommand.removeShortcut(
      CONSTANTS.KEY_DIR.DOWN,
      this.onDownKeyUp
    )
  }

  onLeftKeyUp() {
    this.onKeyup(CONSTANTS.KEY_DIR.LEFT)
  }

  onUpKeyUp() {
    this.onKeyup(CONSTANTS.KEY_DIR.UP)
  }

  onRightKeyUp() {
    this.onKeyup(CONSTANTS.KEY_DIR.RIGHT)
  }

  onDownKeyUp() {
    this.onKeyup(CONSTANTS.KEY_DIR.DOWN)
  }

  //  Handle key events
  onKeyup(dir) {
    if (this.mindMap.renderer.activeNodeList.length > 0) {
      this.focus(dir)
    } else {
      let root = this.mindMap.renderer.root
      this.mindMap.execCommand('GO_TARGET_NODE', root)
    }
  }

  //  Focus the next node
  focus(dir) {
    // Currently focused node
    let currentActiveNode = this.mindMap.renderer.activeNodeList[0]
    // Position of the focused node
    let currentActiveNodeRect = this.getNodeRect(currentActiveNode)
    // Next node to focus
    let targetNode = null
    let targetDis = Infinity
    // Save and track the nearest node
    let checkNodeDis = (rect, node) => {
      let dis = this.getDistance(currentActiveNodeRect, rect)
      if (dis < targetDis) {
        targetNode = node
        targetDis = dis
      }
    }

    // First priority: shadow algorithm
    this.getFocusNodeByShadowAlgorithm({
      currentActiveNode,
      currentActiveNodeRect,
      dir,
      checkNodeDis
    })

    // Second priority: area algorithm
    if (!targetNode) {
      this.getFocusNodeByAreaAlgorithm({
        currentActiveNode,
        currentActiveNodeRect,
        dir,
        checkNodeDis
      })
    }

    // Third priority: simple algorithm
    if (!targetNode) {
      this.getFocusNodeBySimpleAlgorithm({
        currentActiveNode,
        currentActiveNodeRect,
        dir,
        checkNodeDis
      })
    }

    // If found, focus the target node
    if (targetNode) {
      this.mindMap.execCommand('GO_TARGET_NODE', targetNode)
    }
  }

  //  1. Simple algorithm
  getFocusNodeBySimpleAlgorithm({
    currentActiveNode,
    currentActiveNodeRect,
    dir,
    checkNodeDis
  }) {
    // Traverse the node tree
    bfsWalk(this.mindMap.renderer.root, node => {
      // Skip the focused node
      if (node.uid === currentActiveNode.uid) return
      // Position of the node being visited
      let rect = this.getNodeRect(node)
      let { left, top, right, bottom } = rect
      let match = false
      // Left arrow pressed
      if (dir === CONSTANTS.KEY_DIR.LEFT) {
        // Check whether the node is left of the current node
        match = right <= currentActiveNodeRect.left
        // Right arrow pressed
      } else if (dir === CONSTANTS.KEY_DIR.RIGHT) {
        // Check whether the node is right of the current node
        match = left >= currentActiveNodeRect.right
        // Up arrow pressed
      } else if (dir === CONSTANTS.KEY_DIR.UP) {
        // Check whether the node is above the current node
        match = bottom <= currentActiveNodeRect.top
        // Down arrow pressed
      } else if (dir === CONSTANTS.KEY_DIR.DOWN) {
        // Check whether the node is below the current node
        match = top >= currentActiveNodeRect.bottom
      }
      // Matches; check whether it is the nearest node
      if (match) {
        checkNodeDis(rect, node)
      }
    })
  }

  //  2. Shadow algorithm
  getFocusNodeByShadowAlgorithm({
    currentActiveNode,
    currentActiveNodeRect,
    dir,
    checkNodeDis
  }) {
    bfsWalk(this.mindMap.renderer.root, node => {
      if (node.uid === currentActiveNode.uid) return
      let rect = this.getNodeRect(node)
      let { left, top, right, bottom } = rect
      let match = false
      if (dir === CONSTANTS.KEY_DIR.LEFT) {
        match =
          left < currentActiveNodeRect.left &&
          top < currentActiveNodeRect.bottom &&
          bottom > currentActiveNodeRect.top
      } else if (dir === CONSTANTS.KEY_DIR.RIGHT) {
        match =
          right > currentActiveNodeRect.right &&
          top < currentActiveNodeRect.bottom &&
          bottom > currentActiveNodeRect.top
      } else if (dir === CONSTANTS.KEY_DIR.UP) {
        match =
          top < currentActiveNodeRect.top &&
          left < currentActiveNodeRect.right &&
          right > currentActiveNodeRect.left
      } else if (dir === CONSTANTS.KEY_DIR.DOWN) {
        match =
          bottom > currentActiveNodeRect.bottom &&
          left < currentActiveNodeRect.right &&
          right > currentActiveNodeRect.left
      }
      if (match) {
        checkNodeDis(rect, node)
      }
    })
  }

  //  3. Area algorithm
  getFocusNodeByAreaAlgorithm({
    currentActiveNode,
    currentActiveNodeRect,
    dir,
    checkNodeDis
  }) {
    // Center of the focused node
    let cX = (currentActiveNodeRect.right + currentActiveNodeRect.left) / 2
    let cY = (currentActiveNodeRect.bottom + currentActiveNodeRect.top) / 2
    bfsWalk(this.mindMap.renderer.root, node => {
      if (node.uid === currentActiveNode.uid) return
      let rect = this.getNodeRect(node)
      let { left, top, right, bottom } = rect
      // Center of the visited node
      let ccX = (right + left) / 2
      let ccY = (bottom + top) / 2
      // Difference between the node's center and the focused node's center
      let offsetX = ccX - cX
      let offsetY = ccY - cY
      if (offsetX === 0 && offsetY === 0) return
      let match = false
      if (dir === CONSTANTS.KEY_DIR.LEFT) {
        match = offsetX <= 0 && offsetX <= offsetY && offsetX <= -offsetY
      } else if (dir === CONSTANTS.KEY_DIR.RIGHT) {
        match = offsetX > 0 && offsetX >= -offsetY && offsetX >= offsetY
      } else if (dir === CONSTANTS.KEY_DIR.UP) {
        match = offsetY <= 0 && offsetY < offsetX && offsetY < -offsetX
      } else if (dir === CONSTANTS.KEY_DIR.DOWN) {
        match = offsetY > 0 && -offsetY < offsetX && offsetY > offsetX
      }
      if (match) {
        checkNodeDis(rect, node)
      }
    })
  }

  //  Get the node's position info
  getNodeRect(node) {
    let { scaleX, scaleY, translateX, translateY } =
      this.mindMap.draw.transform()
    let { left, top, width, height } = node
    return {
      right: (left + width) * scaleX + translateX,
      bottom: (top + height) * scaleY + translateY,
      left: left * scaleX + translateX,
      top: top * scaleY + translateY
    }
  }

  //  Get the distance between two nodes
  getDistance(node1Rect, node2Rect) {
    let center1 = this.getCenter(node1Rect)
    let center2 = this.getCenter(node2Rect)
    return Math.sqrt(
      Math.pow(center1.x - center2.x, 2) + Math.pow(center1.y - center2.y, 2)
    )
  }

  //  Get the node's center point
  getCenter({ left, right, top, bottom }) {
    return {
      x: (left + right) / 2,
      y: (top + bottom) / 2
    }
  }

  // Work done before the plugin is removed
  beforePluginRemove() {
    this.removeShortcut()
  }

  // Work done before the plugin is uninstalled
  beforePluginDestroy() {
    this.removeShortcut()
  }
}

KeyboardNavigation.instanceName = 'keyboardNavigation'

export default KeyboardNavigation
