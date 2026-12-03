import { keyMap } from './keyMap'

//  Shortcut key and command handling class
export default class KeyCommand {
  //  Constructor
  constructor(opt) {
    this.opt = opt
    this.mindMap = opt.mindMap
    this.shortcutMap = {
      //Enter: [fn]
    }
    this.shortcutMapCache = {}
    this.isPause = false
    this.isInSvg = false
    this.isStopCheckInSvg = false
    this.defaultEnableCheck = this.defaultEnableCheck.bind(this)
    this.bindEvent()
  }

  // Extend the key map
  extendKeyMap(key, code) {
    keyMap[key] = code
  }

  // Remove a key from the key map
  removeKeyMap(key) {
    if (typeof keyMap[key] !== 'undefined') {
      delete keyMap[key]
    }
  }

  //  Pause shortcut handling
  pause() {
    this.isPause = true
  }

  //  Resume shortcut handling
  recovery() {
    this.isPause = false
  }

  //  Save the currently registered shortcuts, then clear them
  save() {
    // If cached data already exists, return
    if (Object.keys(this.shortcutMapCache).length > 0) {
      return
    }
    this.shortcutMapCache = this.shortcutMap
    this.shortcutMap = {}
  }

  //  Restore saved shortcuts, then clear the cache
  restore() {
    // If there is no cached data, return
    if (Object.keys(this.shortcutMapCache).length <= 0) {
      return
    }
    this.shortcutMap = this.shortcutMapCache
    this.shortcutMapCache = {}
  }

  // Stop checking whether the mouse is inside the canvas (requires enableShortcutOnlyWhenMouseInSvg)
  // The library pauses this check before node text, associative line text and outer frame text editing, otherwise Enter could not end editing
  // If you add your own text editing, you can call this before editing too
  stopCheckInSvg() {
    const { enableShortcutOnlyWhenMouseInSvg } = this.mindMap.opt
    if (!enableShortcutOnlyWhenMouseInSvg) return
    this.isStopCheckInSvg = true
  }

  // Resume checking whether the mouse is inside the canvas
  recoveryCheckInSvg() {
    const { enableShortcutOnlyWhenMouseInSvg } = this.mindMap.opt
    if (!enableShortcutOnlyWhenMouseInSvg) return
    this.isStopCheckInSvg = true
  }

  //  Bind events
  bindEvent() {
    this.onKeydown = this.onKeydown.bind(this)
    // Only respond to shortcuts while the mouse is inside the canvas
    this.mindMap.on('svg_mouseenter', () => {
      this.isInSvg = true
    })
    this.mindMap.on('svg_mouseleave', () => {
      this.isInSvg = false
    })
    window.addEventListener('keydown', this.onKeydown)
    this.mindMap.on('beforeDestroy', () => {
      this.unBindEvent()
    })
  }

  // Unbind events
  unBindEvent() {
    window.removeEventListener('keydown', this.onKeydown)
  }

  // Decide from the event target whether to respond to shortcuts
  defaultEnableCheck(e) {
    const target = e.target
    if (target === document.body) return true
    for (let i = 0; i < this.mindMap.editNodeClassList.length; i++) {
      const cur = this.mindMap.editNodeClassList[i]
      if (target.classList.contains(cur)) {
        return true
      }
    }
    return false
  }

  // Key event
  onKeydown(e) {
    const {
      enableShortcutOnlyWhenMouseInSvg,
      beforeShortcutRun,
      customCheckEnableShortcut
    } = this.mindMap.opt
    const checkFn =
      typeof customCheckEnableShortcut === 'function'
        ? customCheckEnableShortcut
        : this.defaultEnableCheck
    if (!checkFn(e)) return
    if (
      this.isPause ||
      (enableShortcutOnlyWhenMouseInSvg &&
        !this.isStopCheckInSvg &&
        !this.isInSvg)
    ) {
      return
    }
    Object.keys(this.shortcutMap).forEach(key => {
      if (this.checkKey(e, key)) {
        // Paste is not blocked because the paste event is listened to
        if (!this.checkKey(e, 'Control+v')) {
          e.stopPropagation()
          e.preventDefault()
        }
        if (typeof beforeShortcutRun === 'function') {
          const isStop = beforeShortcutRun(key, [
            ...this.mindMap.renderer.activeNodeList
          ])
          if (isStop) return
        }
        this.shortcutMap[key].forEach(fn => {
          fn()
        })
      }
    })
  }

  //  Check whether the key matches
  checkKey(e, key) {
    let o = this.getOriginEventCodeArr(e)
    let k = this.getKeyCodeArr(key)
    if (o.length !== k.length) {
      return false
    }
    for (let i = 0; i < o.length; i++) {
      let index = k.findIndex(item => {
        return item === o[i]
      })
      if (index === -1) {
        return false
      } else {
        k.splice(index, 1)
      }
    }
    return true
  }

  //  Get the key array from the event object
  getOriginEventCodeArr(e) {
    let arr = []
    if (e.ctrlKey || e.metaKey) {
      arr.push(keyMap['Control'])
    }
    if (e.altKey) {
      arr.push(keyMap['Alt'])
    }
    if (e.shiftKey) {
      arr.push(keyMap['Shift'])
    }
    if (!arr.includes(e.keyCode)) {
      arr.push(e.keyCode)
    }
    return arr
  }

  // Check whether a modifier combination is pressed
  hasCombinationKey(e) {
    return e.ctrlKey || e.metaKey || e.altKey || e.shiftKey
  }

  //  Get the key array for a shortcut
  getKeyCodeArr(key) {
    let keyArr = key.split(/\s*\+\s*/)
    let arr = []
    keyArr.forEach(item => {
      arr.push(keyMap[item])
    })
    return arr
  }

  //  Add a shortcut command
  /**
   * Enter
   * Tab | Insert
   * Shift + a
   */
  addShortcut(key, fn) {
    key.split(/\s*\|\s*/).forEach(item => {
      if (this.shortcutMap[item]) {
        this.shortcutMap[item].push(fn)
      } else {
        this.shortcutMap[item] = [fn]
      }
    })
  }

  //  Remove a shortcut command
  removeShortcut(key, fn) {
    key.split(/\s*\|\s*/).forEach(item => {
      if (this.shortcutMap[item]) {
        if (fn) {
          let index = this.shortcutMap[item].findIndex(f => {
            return f === fn
          })
          if (index !== -1) {
            this.shortcutMap[item].splice(index, 1)
          }
        } else {
          this.shortcutMap[item] = []
          delete this.shortcutMap[item]
        }
      }
    })
  }

  //  Get the handler for a shortcut
  getShortcutFn(key) {
    let res = []
    key.split(/\s*\|\s*/).forEach(item => {
      res = this.shortcutMap[item] || []
    })
    return res
  }
}
