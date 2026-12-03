import { checkIsNodeStyleDataKey } from '../utils/index'

// Format painter plugin
class Painter {
  constructor({ mindMap }) {
    this.mindMap = mindMap
    this.isInPainter = false
    this.painterNode = null
    this.bindEvent()
  }

  bindEvent() {
    this.painterOneNode = this.painterOneNode.bind(this)
    this.onEndPainter = this.onEndPainter.bind(this)
    this.mindMap.on('node_click', this.painterOneNode)
    this.mindMap.on('draw_click', this.onEndPainter)
  }

  unBindEvent() {
    this.mindMap.off('node_click', this.painterOneNode)
    this.mindMap.off('draw_click', this.onEndPainter)
  }

  // Start format painting
  startPainter() {
    if (this.mindMap.opt.readonly) return
    let activeNodeList = this.mindMap.renderer.activeNodeList
    if (activeNodeList.length <= 0) return
    this.painterNode = activeNodeList[0]
    this.isInPainter = true
    this.mindMap.emit('painter_start')
  }

  // End format painting
  endPainter() {
    this.painterNode = null
    this.isInPainter = false
  }

  onEndPainter() {
    if (!this.isInPainter) return
    this.endPainter()
    this.mindMap.emit('painter_end')
  }

  // Format-paint a node
  painterOneNode(node) {
    if (
      !node ||
      !this.isInPainter ||
      !this.painterNode ||
      !node ||
      node.uid === this.painterNode.uid
    )
      return
    let style = {}
    // Format-paint all styles in effect on the node
    if (!this.mindMap.opt.onlyPainterNodeCustomStyles) {
      style = {
        ...this.painterNode.effectiveStyles
      }
    }
    const painterNodeData = this.painterNode.getData()
    Object.keys(painterNodeData).forEach(key => {
      if (checkIsNodeStyleDataKey(key)) {
        style[key] = painterNodeData[key]
      }
    })
    // Remove the target node's styles first
    this.mindMap.renderer._handleRemoveCustomStyles(node.getData())
    node.setStyles(style)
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

Painter.instanceName = 'painter'

export default Painter
