import btnsSvg from '../../../svg/btns'
import { SVG, Circle, G } from '@svgdotjs/svg.js'

function initQuickCreateChildBtn() {
  if (this.isGeneralization) return
  this._quickCreateChildBtn = null
  this._showQuickCreateChildBtn = false
}

// Show button
function showQuickCreateChildBtn() {
  if (this.isGeneralization || this.getChildrenLength() > 0) return
  // Create button
  if (this._quickCreateChildBtn) {
    this.group.add(this._quickCreateChildBtn)
  } else {
    const { quickCreateChildBtnIcon, expandBtnStyle, expandBtnSize } =
      this.mindMap.opt
    const { icon, style } = quickCreateChildBtnIcon
    let { color, fill } = expandBtnStyle || {
      color: '#808080',
      fill: '#fff'
    }
    color = style.color || color
    // Icon node
    const iconNode = SVG(icon || btnsSvg.quickCreateChild).size(
      expandBtnSize,
      expandBtnSize
    )
    iconNode.css({
      cursor: 'pointer'
    })
    iconNode.x(0).y(-expandBtnSize / 2)
    this.style.iconNode(iconNode, color)
    // Fill node
    const fillNode = new Circle().size(expandBtnSize)
    fillNode.x(0).y(-expandBtnSize / 2)
    fillNode.fill({ color: fill }).css({
      cursor: 'pointer'
    })
    // Container node
    this._quickCreateChildBtn = new G()
    this._quickCreateChildBtn.add(fillNode).add(iconNode)
    this._quickCreateChildBtn.on('click', e => {
      e.stopPropagation()
      this.mindMap.emit('quick_create_btn_click', this)
      const { customQuickCreateChildBtnClick } = this.mindMap.opt
      if (typeof customQuickCreateChildBtnClick === 'function') {
        customQuickCreateChildBtnClick(this)
        return
      }
      this.mindMap.execCommand('INSERT_CHILD_NODE', true, [this])
    })
    this._quickCreateChildBtn.on('dblclick', e => {
      e.stopPropagation()
    })
    this._quickCreateChildBtn.addClass('smm-quick-create-child-btn')
    this.group.add(this._quickCreateChildBtn)
  }
  this._showQuickCreateChildBtn = true
  // Update button
  this.renderer.layout.renderExpandBtn(this, this._quickCreateChildBtn)
}

//  Remove button
function removeQuickCreateChildBtn() {
  if (this.isGeneralization) return
  if (this._quickCreateChildBtn && this._showQuickCreateChildBtn) {
    this._quickCreateChildBtn.remove()
    this._showQuickCreateChildBtn = false
  }
}

// Hide button
function hideQuickCreateChildBtn() {
  if (this.isGeneralization) return
  const { isActive } = this.getData()
  if (!isActive) {
    this.removeQuickCreateChildBtn()
  }
}

export default {
  initQuickCreateChildBtn,
  showQuickCreateChildBtn,
  removeQuickCreateChildBtn,
  hideQuickCreateChildBtn
}
