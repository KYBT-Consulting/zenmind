// Canvas auto-move class
class AutoMove {
  constructor(mindMap) {
    this.mindMap = mindMap
    this.autoMoveTimer = null
  }

  //  Mousemove event
  onMove(x, y, callback = () => {}, handle = () => {}) {
    callback()
    // Detect edge movement
    let step = this.mindMap.opt.selectTranslateStep
    let limit = this.mindMap.opt.selectTranslateLimit
    let count = 0
    // Left edge
    if (x <= this.mindMap.elRect.left + limit) {
      handle('left', step)
      this.mindMap.view.translateX(step)
      count++
    }
    // Right edge
    if (x >= this.mindMap.elRect.right - limit) {
      handle('right', step)
      this.mindMap.view.translateX(-step)
      count++
    }
    // Top edge
    if (y <= this.mindMap.elRect.top + limit) {
      handle('top', step)
      this.mindMap.view.translateY(step)
      count++
    }
    // Bottom edge
    if (y >= this.mindMap.elRect.bottom - limit) {
      handle('bottom', step)
      this.mindMap.view.translateY(-step)
      count++
    }
    if (count > 0) {
      this.startAutoMove(x, y, callback, handle)
    }
  }

  //  Start auto-moving
  startAutoMove(x, y, callback, handle) {
    this.autoMoveTimer = setTimeout(() => {
      this.onMove(x, y, callback, handle)
    }, 20)
  }

  // Clear the auto-move timer
  clearAutoMoveTimer() {
    clearTimeout(this.autoMoveTimer)
  }
}

export default AutoMove
