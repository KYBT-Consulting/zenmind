import { CONSTANTS } from '../constants/constant'

// This plugin adds a dir field to the node data's data
/*
  Cases where the data must be updated:

   1. Data at instantiation
   2. Calls to setData and updateData
   3. After a command runs
   4. Layout switches
*/

class MindMapLayoutPro {
  constructor(opt) {
    this.opt = opt
    this.mindMap = opt.mindMap
    this.init()
  }

  init() {
    this.updateNodeTree = this.updateNodeTree.bind(this)
    this.afterExecCommand = this.afterExecCommand.bind(this)
    this.layoutChange = this.layoutChange.bind(this)

    // Handle data passed in at instantiation
    if (this.mindMap.opt.data && this.isMindMapLayout()) {
      this.updateNodeTree(this.mindMap.opt.data)
    }

    this.mindMap.on('layout_change', this.layoutChange)
    this.mindMap.on('afterExecCommand', this.afterExecCommand)
    this.mindMap.on('before_update_data', this.updateNodeTree)
    this.mindMap.on('before_set_data', this.updateNodeTree)
  }

  restore() {
    this.mindMap.off('layout_change', this.layoutChange)
    this.mindMap.off('afterExecCommand', this.afterExecCommand)
    this.mindMap.off('before_update_data', this.updateNodeTree)
    this.mindMap.off('before_set_data', this.updateNodeTree)
  }

  // Listen for the after-command event
  afterExecCommand(name) {
    if (!this.isMindMapLayout()) return
    if (
      ![
        'BACK',
        'FORWARD',
        'INSERT_NODE',
        'INSERT_MULTI_NODE',
        'INSERT_CHILD_NODE',
        'INSERT_MULTI_CHILD_NODE',
        'INSERT_PARENT_NODE',
        'UP_NODE',
        'DOWN_NODE',
        'MOVE_UP_ONE_LEVEL',
        'INSERT_AFTER',
        'INSERT_BEFORE',
        'MOVE_NODE_TO',
        'REMOVE_NODE',
        'REMOVE_CURRENT_NODE',
        'PASTE_NODE',
        'CUT_NODE'
      ].includes(name)
    )
      return
    this.updateRenderTree()
  }

  // Update the layout
  layoutChange(layout) {
    if (layout === CONSTANTS.LAYOUT.MIND_MAP) {
      this.updateRenderTree()
    }
  }

  // Update the current render tree
  updateRenderTree() {
    this.updateNodeTree(this.mindMap.renderer.renderTree)
  }

  // Update the node tree, changing where second-level nodes are placed
  updateNodeTree(tree) {
    if (!this.isMindMapLayout()) return
    const root = tree
    const childrenLength = root.children.length
    if (childrenLength <= 0) return
    const center = Math.ceil(childrenLength / 2)
    root.children.forEach((item, index) => {
      if (index + 1 <= center) {
        item.data.dir = CONSTANTS.LAYOUT_GROW_DIR.RIGHT
      } else {
        item.data.dir = CONSTANTS.LAYOUT_GROW_DIR.LEFT
      }
    })
  }

  // Check whether the current layout is the mind map layout
  isMindMapLayout() {
    return this.mindMap.opt.layout === CONSTANTS.LAYOUT.MIND_MAP
  }

  // Work done before the plugin is removed
  beforePluginRemove() {
    this.restore()
  }

  // Work done before the plugin is uninstalled
  beforePluginDestroy() {
    this.restore()
  }
}

MindMapLayoutPro.instanceName = 'mindMapLayoutPro'

export default MindMapLayoutPro
