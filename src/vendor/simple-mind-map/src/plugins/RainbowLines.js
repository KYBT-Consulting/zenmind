import { walk, getNodeDataIndex } from '../utils/index'

const defaultColorsList = [
  'rgb(255, 213, 73)',
  'rgb(255, 136, 126)',
  'rgb(107, 225, 141)',
  'rgb(151, 171, 255)',
  'rgb(129, 220, 242)',
  'rgb(255, 163, 125)',
  'rgb(152, 132, 234)'
]

// Rainbow lines plugin
class RainbowLines {
  constructor({ mindMap }) {
    this.mindMap = mindMap
  }

  // Update the rainbow line config
  updateRainLinesConfig(config = {}) {
    const newConfig = this.mindMap.opt.rainbowLinesConfig || {}
    newConfig.open = !!config.open
    newConfig.colorsList = Array.isArray(config.colorsList)
      ? config.colorsList
      : []
    // If rainbow lines are on, first remove all nodes' custom line color config
    if (this.mindMap.opt.rainbowLinesConfig.open) {
      this.removeNodeLineColor()
    }
    this.mindMap.render()
  }

  // Remove line colors from all nodes
  removeNodeLineColor() {
    const tree = this.mindMap.renderer.renderTree
    if (!tree) return
    walk(
      tree,
      null,
      cur => {
        delete cur.data.lineColor
      },
      null,
      true
    )
    this.mindMap.command.addHistory()
  }

  // Get a node's second-level ancestor
  getSecondLayerAncestor(node) {
    if (node.layerIndex === 0) {
      return null
    } else if (node.layerIndex === 1) {
      return node
    } else {
      let res = null
      let parent = node.parent
      while (parent) {
        if (parent.layerIndex === 1) {
          return parent
        }
        parent = parent.parent
      }
      return res
    }
  }

  // Get the color list
  getColorsList() {
    const { rainbowLinesConfig } = this.mindMap.opt
    return rainbowLinesConfig &&
      Array.isArray(rainbowLinesConfig.colorsList) &&
      rainbowLinesConfig.colorsList.length > 0
      ? rainbowLinesConfig.colorsList
      : [...defaultColorsList]
  }

  // Get a node's rainbow line color
  getNodeColor(node) {
    const { rainbowLinesConfig } = this.mindMap.opt
    if (!rainbowLinesConfig || !rainbowLinesConfig.open) return ''
    const ancestor = this.getSecondLayerAncestor(node)
    if (!ancestor) return
    const index = getNodeDataIndex(ancestor)
    const colorsList = this.getColorsList()
    return colorsList[index % colorsList.length]
  }
}

RainbowLines.instanceName = 'rainbowLines'

export default RainbowLines
