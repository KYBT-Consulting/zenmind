// Node image resize plugin
import { resizeImgSizeByOriginRatio } from '../utils/index'
import btnsSvg from '../svg/btns'

class NodeImgAdjust {
  //  Constructor
  constructor({ mindMap }) {
    this.mindMap = mindMap
    this.handleEl = null // Custom element used to render the temporary image and resize buttons
    this.isShowHandleEl = false // Whether the custom element is shown
    this.node = null // Current node instance
    this.img = null // Current node's image element
    this.rect = null // Current image element's size info
    this.isMousedown = false // Whether the resize button is currently held
    this.mousedownDrawTransform = null //Canvas transform at mousedown
    this.mousedownOffset = {
      // Distance between the mousedown point and the image's bottom-right corner
      x: 0,
      y: 0
    }
    this.currentImgWidth = 0 // Live image size while dragging
    this.currentImgHeight = 0
    this.isAdjusted = false // Whether rendering is in progress after a drag ended
    this.bindEvent()
  }

  // Listen for events
  bindEvent() {
    this.onNodeImgMouseleave = this.onNodeImgMouseleave.bind(this)
    this.onNodeImgMousemove = this.onNodeImgMousemove.bind(this)
    this.onMousemove = this.onMousemove.bind(this)
    this.onMouseup = this.onMouseup.bind(this)
    this.onRenderEnd = this.onRenderEnd.bind(this)
    this.onScale = this.onScale.bind(this)
    this.mindMap.on('node_img_mouseleave', this.onNodeImgMouseleave)
    this.mindMap.on('node_img_mousemove', this.onNodeImgMousemove)
    this.mindMap.on('mousemove', this.onMousemove)
    this.mindMap.on('mouseup', this.onMouseup)
    this.mindMap.on('node_mouseup', this.onMouseup)
    this.mindMap.on('node_tree_render_end', this.onRenderEnd)
    this.mindMap.on('scale', this.onScale)
  }

  // Unbind events
  unBindEvent() {
    this.mindMap.off('node_img_mouseleave', this.onNodeImgMouseleave)
    this.mindMap.off('node_img_mousemove', this.onNodeImgMousemove)
    this.mindMap.off('mousemove', this.onMousemove)
    this.mindMap.off('mouseup', this.onMouseup)
    this.mindMap.off('node_mouseup', this.onMouseup)
    this.mindMap.off('node_tree_render_end', this.onRenderEnd)
    this.mindMap.off('scale', this.onScale)
  }

  // If the canvas is zoomed while the buttons are shown, update their position
  onScale() {
    if (this.node && this.img && this.isShowHandleEl) {
      this.rect = this.img.rbox()
      this.setHandleElRect()
    }
  }

  // Node image mousemove event
  onNodeImgMousemove(node, img) {
    // Return if a resize drag is in progress
    if (this.isMousedown || this.isAdjusted || this.mindMap.opt.readonly) return
    // Return if moving within the current node and the custom element is already shown
    if (this.node && this.node.uid === node.uid && this.isShowHandleEl) return
    // Update current node info
    this.node = node
    this.img = img
    this.rect = this.img.rbox()
    // Show the custom element
    this.showHandleEl()
  }

  // Node image mouseleave event
  onNodeImgMouseleave() {
    if (this.isMousedown) return
    this.hideHandleEl()
  }

  // Hide the node's actual image
  hideNodeImage() {
    if (!this.img) return
    this.img.hide()
  }

  // Show the node's actual image
  showNodeImage() {
    if (!this.img) return
    this.img.show()
  }

  // Show the custom element
  showHandleEl() {
    if (this.isShowHandleEl) return
    if (!this.handleEl) {
      this.createResizeBtnEl()
    }
    this.setHandleElRect()
    this.handleEl.style.display = 'block'
    this.isShowHandleEl = true
  }

  // Hide the custom element
  hideHandleEl() {
    if (!this.isShowHandleEl) return
    this.isShowHandleEl = false
    this.handleEl.style.display = 'none'
    this.handleEl.style.backgroundImage = ``
    this.handleEl.style.width = 0
    this.handleEl.style.height = 0
    this.handleEl.style.left = 0
    this.handleEl.style.top = 0
  }

  // Set the custom element's size and position
  setHandleElRect() {
    let { width, height, x, y } = this.rect
    this.handleEl.style.left = `${x}px`
    this.handleEl.style.top = `${y}px`
    this.currentImgWidth = width
    this.currentImgHeight = height
    this.updateHandleElSize()
  }

  // Update the custom element's width and height
  updateHandleElSize() {
    this.handleEl.style.width = `${this.currentImgWidth}px`
    this.handleEl.style.height = `${this.currentImgHeight}px`
  }

  // Create the resize button element
  createResizeBtnEl() {
    const {
      imgResizeBtnSize,
      customResizeBtnInnerHTML,
      customDeleteBtnInnerHTML
    } = this.mindMap.opt
    // Container element
    this.handleEl = document.createElement('div')
    this.handleEl.style.cssText = `
      pointer-events: none;
      position: fixed;
	    display:none;
      background-size: cover;
    `
    this.handleEl.className = 'node-img-handle'
    // Resize button element
    const btnEl = document.createElement('div')
    btnEl.innerHTML = customResizeBtnInnerHTML || btnsSvg.imgAdjust
    btnEl.style.cssText = `
      position: absolute;
      right: 0;
      bottom: 0;
      pointer-events: auto;
      background-color: rgba(0, 0, 0, 0.3);
      width: ${imgResizeBtnSize}px;
      height: ${imgResizeBtnSize}px;
      display: flex;
      justify-content: center;
      align-items: center;
      cursor: nwse-resize;
    `
    btnEl.className = 'node-image-resize'
    // Bind events to the button element
    btnEl.addEventListener('mouseenter', () => {
      // Entering the button fires the node image's mouseleave, so show the button again
      this.showHandleEl()
    })
    btnEl.addEventListener('mouseleave', () => {
      // Leaving the button hides it
      if (this.isMousedown) return
      this.hideHandleEl()
    })
    btnEl.addEventListener('mousedown', e => {
      e.stopPropagation()
      e.preventDefault()
      this.onMousedown(e)
    })
    btnEl.addEventListener('mouseup', e => {
      setTimeout(() => {
        //Handle an immediate release after click; processed after other events
        this.hideHandleEl()
        this.isAdjusted = false
      }, 0)
    })
    btnEl.addEventListener('click', e => {
      e.stopPropagation()
    })
    this.handleEl.appendChild(btnEl)
    // Delete button
    const btnRemove = document.createElement('div')
    this.handleEl.prepend(btnRemove)
    btnRemove.className = 'node-image-remove'
    btnRemove.innerHTML = customDeleteBtnInnerHTML || btnsSvg.remove
    btnRemove.style.cssText = `
      position: absolute;
      right: 0;top:0;color:#fff;
      pointer-events: auto;
      background-color: rgba(0, 0, 0, 0.3);
      width: ${imgResizeBtnSize}px;
      height: ${imgResizeBtnSize}px;
      display: flex;
      justify-content: center;
      align-items: center;
      cursor: pointer;
    `
    btnRemove.addEventListener('mouseenter', e => {
      this.showHandleEl()
    })
    btnRemove.addEventListener('mouseleave', e => {
      if (this.isMousedown) return
      this.hideHandleEl()
    })
    btnRemove.addEventListener('click', async e => {
      let stop = false
      if (typeof this.mindMap.opt.beforeDeleteNodeImg === 'function') {
        stop = await this.mindMap.opt.beforeDeleteNodeImg(this.node)
      }
      if (!stop) {
        this.mindMap.execCommand('SET_NODE_IMAGE', this.node, { url: null })
        this.mindMap.emit('delete_node_img_from_delete_btn', this.node)
      }
    })
    // Add the element to the page
    const targetNode = this.mindMap.opt.customInnerElsAppendTo || document.body
    targetNode.appendChild(this.handleEl)
  }

  // Mouse button down event
  onMousedown(e) {
    this.mindMap.emit('node_img_adjust_btn_mousedown', this.node)
    this.isMousedown = true
    this.mousedownDrawTransform = this.mindMap.draw.transform()
    // Hide the node's actual image
    this.hideNodeImage()
    this.mousedownOffset.x = e.clientX - this.rect.x2
    this.mousedownOffset.y = e.clientY - this.rect.y2
    // Render the node image onto the custom element
    this.handleEl.style.backgroundImage = `url(${this.node.getData('image')})`
  }

  // Mouse move
  onMousemove(e) {
    if (!this.isMousedown) return
    e.preventDefault()
    const { scaleX, scaleY } = this.mousedownDrawTransform
    // Original image size
    const { width: imageOriginWidth, height: imageOriginHeight } =
      this.node.getData('imageSize')
    let {
      minImgResizeWidth,
      minImgResizeHeight,
      maxImgResizeWidthInheritTheme,
      maxImgResizeWidth,
      maxImgResizeHeight
    } = this.mindMap.opt
    // Minimum image size set by the theme
    const minRatio = minImgResizeWidth / minImgResizeHeight
    const oRatio = imageOriginWidth / imageOriginHeight
    if (minRatio > oRatio) {
      // If the minimum aspect ratio exceeds the image's original ratio, adjust the minimum height
      minImgResizeHeight = minImgResizeWidth / oRatio
    } else {
      // Otherwise adjust the minimum width
      minImgResizeWidth = minImgResizeHeight * oRatio
    }
    // Maximum image size set by the theme
    let imgMaxWidth, imgMaxHeight
    if (maxImgResizeWidthInheritTheme) {
      imgMaxWidth = this.mindMap.getThemeConfig('imgMaxWidth')
      imgMaxHeight = this.mindMap.getThemeConfig('imgMaxHeight')
    } else {
      imgMaxWidth = maxImgResizeWidth
      imgMaxHeight = maxImgResizeHeight
    }
    imgMaxWidth = imgMaxWidth * scaleX
    imgMaxHeight = imgMaxHeight * scaleY
    // Compute the live image size for the current drag position
    let newWidth = Math.abs(e.clientX - this.rect.x - this.mousedownOffset.x)
    let newHeight = Math.abs(e.clientY - this.rect.y - this.mousedownOffset.y)
    // Clamp to minimum
    if (newWidth < minImgResizeWidth) newWidth = minImgResizeWidth
    if (newHeight < minImgResizeHeight) newHeight = minImgResizeHeight
    // Clamp to maximum
    if (newWidth > imgMaxWidth) newWidth = imgMaxWidth
    if (newHeight > imgMaxHeight) newHeight = imgMaxHeight
    const [actWidth, actHeight] = resizeImgSizeByOriginRatio(
      imageOriginWidth,
      imageOriginHeight,
      newWidth,
      newHeight
    )
    this.currentImgWidth = actWidth
    this.currentImgHeight = actHeight
    this.updateHandleElSize()
  }

  // Mouse up
  onMouseup() {
    if (!this.isMousedown) return
    // Show the node's actual image
    this.showNodeImage()
    // Hide the custom element
    this.hideHandleEl()
    // Update the node image to the new size
    const { image, imageTitle } = this.node.getData()
    const { scaleX, scaleY } = this.mousedownDrawTransform
    const newWidth = this.currentImgWidth / scaleX
    const newHeight = this.currentImgHeight / scaleY
    if (
      Math.abs(newWidth - this.rect.width) > 1 ||
      Math.abs(newHeight - this.rect.height) > 1
    ) {
      this.mindMap.execCommand('SET_NODE_IMAGE', this.node, {
        url: image,
        title: imageTitle,
        width: newWidth,
        height: newHeight,
        custom: true // Marks the image size as custom
      })
      this.isAdjusted = true
    }
    this.isMousedown = false
    this.mousedownDrawTransform = null
    this.mousedownOffset.x = 0
    this.mousedownOffset.y = 0
  }

  // Render complete event
  onRenderEnd() {
    if (!this.isAdjusted) {
      this.hideHandleEl()
      return
    }
    this.isAdjusted = false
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

NodeImgAdjust.instanceName = 'nodeImgAdjust'

export default NodeImgAdjust
