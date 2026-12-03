import EventEmitter from 'eventemitter3'
import { CONSTANTS } from '../../constants/constant'

//  Event class
class Event extends EventEmitter {
  //  Constructor
  constructor(opt = {}) {
    super()
    this.opt = opt
    this.mindMap = opt.mindMap
    this.isLeftMousedown = false
    this.isRightMousedown = false
    this.isMiddleMousedown = false
    this.mousedownPos = {
      x: 0,
      y: 0
    }
    this.mousemovePos = {
      x: 0,
      y: 0
    }
    this.mousemoveOffset = {
      x: 0,
      y: 0
    }
    this.bindFn()
    this.bind()
  }

  //  Bind function context
  bindFn() {
    this.onBodyMousedown = this.onBodyMousedown.bind(this)
    this.onBodyClick = this.onBodyClick.bind(this)
    this.onDrawClick = this.onDrawClick.bind(this)
    this.onMousedown = this.onMousedown.bind(this)
    this.onMousemove = this.onMousemove.bind(this)
    this.onMouseup = this.onMouseup.bind(this)
    this.onNodeMouseup = this.onNodeMouseup.bind(this)
    this.onMousewheel = this.onMousewheel.bind(this)
    this.onContextmenu = this.onContextmenu.bind(this)
    this.onSvgMousedown = this.onSvgMousedown.bind(this)
    this.onKeyup = this.onKeyup.bind(this)
    this.onMouseenter = this.onMouseenter.bind(this)
    this.onMouseleave = this.onMouseleave.bind(this)
  }

  //  Bind events
  bind() {
    document.body.addEventListener('mousedown', this.onBodyMousedown)
    document.body.addEventListener('click', this.onBodyClick)
    this.mindMap.svg.on('click', this.onDrawClick)
    this.mindMap.el.addEventListener('mousedown', this.onMousedown)
    this.mindMap.svg.on('mousedown', this.onSvgMousedown)
    window.addEventListener('mousemove', this.onMousemove)
    window.addEventListener('mouseup', this.onMouseup)
    this.on('node_mouseup', this.onNodeMouseup)
    this.mindMap.el.addEventListener('wheel', this.onMousewheel, { passive: false })
    this.mindMap.svg.on('contextmenu', this.onContextmenu)
    this.mindMap.svg.on('mouseenter', this.onMouseenter)
    this.mindMap.svg.on('mouseleave', this.onMouseleave)
    window.addEventListener('keyup', this.onKeyup)
  }

  //  Unbind an event
  unbind() {
    document.body.removeEventListener('mousedown', this.onBodyMousedown)
    document.body.removeEventListener('click', this.onBodyClick)
    this.mindMap.svg.off('click', this.onDrawClick)
    this.mindMap.el.removeEventListener('mousedown', this.onMousedown)
    window.removeEventListener('mousemove', this.onMousemove)
    window.removeEventListener('mouseup', this.onMouseup)
    this.off('node_mouseup', this.onNodeMouseup)
    this.mindMap.el.removeEventListener('wheel', this.onMousewheel)
    this.mindMap.svg.off('contextmenu', this.onContextmenu)
    this.mindMap.svg.off('mouseenter', this.onMouseenter)
    this.mindMap.svg.off('mouseleave', this.onMouseleave)
    window.removeEventListener('keyup', this.onKeyup)
  }

  //   Canvas click event
  onDrawClick(e) {
    this.emit('draw_click', e)
  }

  // Page mousedown event
  onBodyMousedown(e) {
    this.emit('body_mousedown', e)
  }

  // Page click event
  onBodyClick(e) {
    this.emit('body_click', e)
  }

  //   SVG canvas mousedown event
  onSvgMousedown(e) {
    this.emit('svg_mousedown', e)
  }

  //  Mousedown event
  onMousedown(e) {
    // Left mouse button
    if (e.which === 1) {
      this.isLeftMousedown = true
    } else if (e.which === 3) {
      this.isRightMousedown = true
    } else if (e.which === 2) {
      this.isMiddleMousedown = true
    }
    this.mousedownPos.x = e.clientX
    this.mousedownPos.y = e.clientY
    this.emit('mousedown', e, this)
  }

  //  Mousemove event
  onMousemove(e) {
    let { useLeftKeySelectionRightKeyDrag } = this.mindMap.opt
    this.mousemovePos.x = e.clientX
    this.mousemovePos.y = e.clientY
    this.mousemoveOffset.x = e.clientX - this.mousedownPos.x
    this.mousemoveOffset.y = e.clientY - this.mousedownPos.y
    this.emit('mousemove', e, this)
    if (
      this.isMiddleMousedown ||
      (useLeftKeySelectionRightKeyDrag
        ? this.isRightMousedown
        : this.isLeftMousedown)
    ) {
      e.preventDefault()
      this.emit('drag', e, this)
    }
  }

  //  Mouseup event
  onMouseup(e) {
    this.onNodeMouseup()
    this.emit('mouseup', e, this)
  }

  // Node mouseup event
  onNodeMouseup() {
    this.isLeftMousedown = false
    this.isRightMousedown = false
    this.isMiddleMousedown = false
  }

  //  Mouse wheel / touchpad scroll
  onMousewheel(e) {
    e.stopPropagation()
    e.preventDefault()
    const dirs = []
    if (e.deltaY < 0) dirs.push(CONSTANTS.DIR.UP)
    if (e.deltaY > 0) dirs.push(CONSTANTS.DIR.DOWN)
    if (e.deltaX < 0) dirs.push(CONSTANTS.DIR.LEFT)
    if (e.deltaX > 0) dirs.push(CONSTANTS.DIR.RIGHT)
    // Check whether it is a touchpad
    let isTouchPad = false
    // mac, windows
    // if (e.wheelDeltaY === e.deltaY * -3 || Math.abs(e.wheelDeltaY) <= 10) {
    //   isTouchPad = true
    // }
    const { customCheckIsTouchPad } = this.mindMap.opt
    if (typeof customCheckIsTouchPad === 'function') {
      isTouchPad = customCheckIsTouchPad(e)
    } else {
      isTouchPad = Math.abs(e.deltaY) <= 10 || (e.ctrlKey && Math.abs(e.deltaY) < 50)
    }
    this.emit('mousewheel', e, dirs, this, isTouchPad)
  }

  //  Context menu event
  onContextmenu(e) {
    e.preventDefault()
    // On Mac, Ctrl+left click fires contextmenu for some reason
    if (e.ctrlKey) return
    this.emit('contextmenu', e)
  }

  //  Keyup event
  onKeyup(e) {
    this.emit('keyup', e)
  }

  // Enter
  onMouseenter(e) {
    this.emit('svg_mouseenter', e)
  }

  // Leave
  onMouseleave(e) {
    this.emit('svg_mouseleave', e)
  }
}

export default Event
