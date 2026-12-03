import { throttle } from '../utils/index'
import { CONSTANTS } from '../constants/constant'

// Scrollbar plugin
class Scrollbar {
  //  Constructor
  constructor(opt) {
    this.mindMap = opt.mindMap
    this.scrollbarWrapSize = {
      width: 0, // Container width of the horizontal scrollbar
      height: 0 // Container height of the vertical scrollbar
    }
    // Actual mind map height
    this.chartHeight = 0
    this.chartWidth = 0
    this.reset()
    this.bindEvent()
  }

  // Reset data
  reset() {
    // Type of scrollbar being dragged
    this.currentScrollType = ''
    this.isMousedown = false
    this.mousedownPos = {
      x: 0,
      y: 0
    }
    // Scrollbar position at mousedown
    this.mousedownScrollbarPos = 0
  }

  // Bind events
  bindEvent() {
    this.onMousemove = this.onMousemove.bind(this)
    this.onMouseup = this.onMouseup.bind(this)
    this.updateScrollbar = this.updateScrollbar.bind(this)
    this.updateScrollbar = throttle(this.updateScrollbar, 16, this) // Add throttling
    this.mindMap.on('mousemove', this.onMousemove)
    this.mindMap.on('mouseup', this.onMouseup)
    this.mindMap.on('node_tree_render_end', this.updateScrollbar)
    this.mindMap.on('view_data_change', this.updateScrollbar)
    this.mindMap.on('resize', this.updateScrollbar)
  }

  // Unbind events
  unBindEvent() {
    this.mindMap.off('mousemove', this.onMousemove)
    this.mindMap.off('mouseup', this.onMouseup)
    this.mindMap.off('node_tree_render_end', this.updateScrollbar)
    this.mindMap.off('view_data_change', this.updateScrollbar)
    this.mindMap.off('resize', this.updateScrollbar)
  }

  // Update scrollbars after render and on data changes
  updateScrollbar() {
    // No update needed while a scrollbar is being dragged
    if (this.isMousedown) return
    const res = this.calculationScrollbar()
    this.emitEvent(res)
  }

  // Emit scrollbar change event
  emitEvent(data) {
    this.mindMap.emit('scrollbar_change', data)
  }

  // Set the scrollbar container size: width for the horizontal scrollbar, height for the vertical one
  setScrollBarWrapSize(width, height) {
    this.scrollbarWrapSize.width = width
    this.scrollbarWrapSize.height = height
  }

  // Compute scrollbar size and position
  calculationScrollbar() {
    const rect = this.mindMap.draw.rbox()
    // Subtract the canvas offset from the top-left of the browser window
    const elRect = this.mindMap.elRect
    rect.x -= elRect.left
    rect.y -= elRect.top

    // Vertical scrollbar
    const canvasHeight = this.mindMap.height // Canvas height
    const paddingY = canvasHeight / 2 // Allowed overflow at each end; defaults to half the height
    const chartHeight = rect.height + paddingY * 2 // Mind map height
    this.chartHeight = chartHeight
    const chartTop = rect.y - paddingY // Distance from the mind map top to the canvas top
    const height = Math.min((canvasHeight / chartHeight) * 100, 100) // Scrollbar height = canvas height / mind map height
    let top = (-chartTop / chartHeight) * 100 // Scrollbar offset = distance from mind map top to canvas top / mind map height
    // Check whether the bounds are reached
    if (top < 0) {
      top = 0
    }
    if (top > 100 - height) {
      top = 100 - height
    }

    // Horizontal scrollbar
    const canvasWidth = this.mindMap.width
    const paddingX = canvasWidth / 2
    const chartWidth = rect.width + paddingX * 2
    this.chartWidth = chartWidth
    const chartLeft = rect.x - paddingX
    const width = Math.min((canvasWidth / chartWidth) * 100, 100)
    let left = (-chartLeft / chartWidth) * 100
    if (left < 0) {
      left = 0
    }
    if (left > 100 - width) {
      left = 100 - width
    }

    const res = {
      // Vertical scrollbar
      vertical: {
        top,
        height
      },
      // Horizontal scrollbar
      horizontal: {
        left,
        width
      }
    }

    return res
  }

  // Scrollbar mousedown handler
  onMousedown(e, type) {
    e.preventDefault()
    e.stopPropagation()
    this.currentScrollType = type
    this.isMousedown = true
    this.mousedownPos = {
      x: e.clientX,
      y: e.clientY
    }
    // Save the scrollbar's current position
    const styles = window.getComputedStyle(e.target)
    if (type === CONSTANTS.SCROLL_BAR_DIR.VERTICAL) {
      this.mousedownScrollbarPos = Number.parseFloat(styles.top)
    } else {
      this.mousedownScrollbarPos = Number.parseFloat(styles.left)
    }
  }

  // Mousemove handler
  onMousemove(e) {
    if (!this.isMousedown) {
      return
    }
    e.preventDefault()
    e.stopPropagation()
    if (this.currentScrollType === CONSTANTS.SCROLL_BAR_DIR.VERTICAL) {
      const oy = e.clientY - this.mousedownPos.y + this.mousedownScrollbarPos
      this.updateMindMapView(CONSTANTS.SCROLL_BAR_DIR.VERTICAL, oy)
    } else {
      const ox = e.clientX - this.mousedownPos.x + this.mousedownScrollbarPos
      this.updateMindMapView(CONSTANTS.SCROLL_BAR_DIR.HORIZONTAL, ox)
    }
  }

  // Mouseup handler
  onMouseup() {
    this.isMousedown = false
    this.reset()
  }

  // Update view
  updateMindMapView(type, offset) {
    const scrollbarData = this.calculationScrollbar()
    const t = this.mindMap.draw.transform()
    const drawRect = this.mindMap.draw.rbox()
    const rootRect = this.mindMap.renderer.root.group.rbox()
    const rootCenterOffset = this.mindMap.renderer.layout.getRootCenterOffset(
      rootRect.width,
      rootRect.height
    )
    if (type === CONSTANTS.SCROLL_BAR_DIR.VERTICAL) {
      // New scrollbar position
      let oy = offset
      // Check whether either end is reached
      if (oy <= 0) {
        oy = 0
      }
      const max =
        ((100 - scrollbarData.vertical.height) / 100) *
        this.scrollbarWrapSize.height
      if (oy >= max) {
        oy = max
      }
      // Convert to a percentage
      const oyPercentage = (oy / this.scrollbarWrapSize.height) * 100
      // Convert to a distance relative to the graphic height
      const oyPx = (-oyPercentage / 100) * this.chartHeight
      // Distance from the node center to the top of the graphic
      const yOffset = rootRect.y - drawRect.y
      // Padding
      const paddingY = this.mindMap.height / 2
      // New graphic position
      const chartTop =
        oyPx +
        yOffset -
        paddingY * t.scaleY +
        paddingY -
        rootCenterOffset.y * t.scaleY +
        ((this.mindMap.height - this.mindMap.initHeight) / 2) * t.scaleY // The canvas size changed but the mind map's transform origin is still the old position, so add the change in center point
      this.mindMap.view.translateYTo(chartTop)
      this.emitEvent({
        horizontal: scrollbarData.horizontal,
        vertical: {
          top: oyPercentage,
          height: scrollbarData.vertical.height
        }
      })
    } else {
      // New scrollbar position
      let ox = offset
      // Check whether either end is reached
      if (ox <= 0) {
        ox = 0
      }
      const max =
        ((100 - scrollbarData.horizontal.width) / 100) *
        this.scrollbarWrapSize.width
      if (ox >= max) {
        ox = max
      }
      // Convert to a percentage
      const oxPercentage = (ox / this.scrollbarWrapSize.width) * 100
      // Convert to a distance relative to the graphic width
      const oxPx = (-oxPercentage / 100) * this.chartWidth
      // Distance from the node center to the left edge of the graphic
      const xOffset = rootRect.x - drawRect.x
      // Padding
      const paddingX = this.mindMap.width / 2
      // New graphic position
      const chartLeft =
        oxPx +
        xOffset -
        paddingX * t.scaleX +
        paddingX -
        rootCenterOffset.x * t.scaleX +
        ((this.mindMap.width - this.mindMap.initWidth) / 2) * t.scaleX // The canvas size changed but the mind map's transform origin is still the old position, so add the change in center point
      this.mindMap.view.translateXTo(chartLeft)
      this.emitEvent({
        vertical: scrollbarData.vertical,
        horizontal: {
          left: oxPercentage,
          width: scrollbarData.horizontal.width
        }
      })
    }
  }

  // Scrollbar click event
  onClick(e, type) {
    let offset = 0
    if (type === CONSTANTS.SCROLL_BAR_DIR.VERTICAL) {
      offset = e.clientY - e.currentTarget.getBoundingClientRect().top
    } else {
      offset = e.clientX - e.currentTarget.getBoundingClientRect().left
    }
    this.updateMindMapView(type, offset)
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

Scrollbar.instanceName = 'scrollbar'

export default Scrollbar
