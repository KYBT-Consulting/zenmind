import btnsSvg from '../../../svg/btns'
import { SVG, Circle, G, Text } from '@svgdotjs/svg.js'
import { isUndef } from '../../../utils'

// Create the content of the expand/collapse button
function createExpandNodeContent() {
  if (this._openExpandNode) {
    return
  }
  const { expandBtnSize, expandBtnIcon, isShowExpandNum } = this.mindMap.opt
  let { close, open } = expandBtnIcon || {}
  // Decide from config whether to show the count button
  if (isShowExpandNum) {
    // Expanded node
    this._openExpandNode = new Text()
    this._openExpandNode.addClass('smm-expand-btn-text')
    // Center text vertically
    this._openExpandNode.attr({
      'text-anchor': 'middle',
      'dominant-baseline': 'middle',
      x: expandBtnSize / 2,
      y: 2
    })
  } else {
    this._openExpandNode = SVG(open || btnsSvg.open).size(
      expandBtnSize,
      expandBtnSize
    )
    this._openExpandNode.x(0).y(-expandBtnSize / 2)
  }
  // Collapsed node
  this._closeExpandNode = SVG(close || btnsSvg.close).size(
    expandBtnSize,
    expandBtnSize
  )
  this._closeExpandNode.x(0).y(-expandBtnSize / 2)
  // Fill node
  this._fillExpandNode = new Circle().size(expandBtnSize)
  this._fillExpandNode.x(0).y(-expandBtnSize / 2)

  // Set styles
  this.style.iconBtn(
    this._openExpandNode,
    this._closeExpandNode,
    this._fillExpandNode
  )
}
function sumNode(data = []) {
  return data.reduce(
    (total, cur) => total + this.sumNode(cur.children || []),
    data.length
  )
}
//  Create or update the expand/collapse button content
function updateExpandBtnNode() {
  let { expand } = this.getData()
  // Return if the expanded state is the same as last time
  if (expand === this._lastExpandBtnType) return
  if (this._expandBtn) {
    this._expandBtn.clear()
  }
  this.createExpandNodeContent()
  let node
  if (expand === false) {
    node = this._openExpandNode
    this._lastExpandBtnType = false
  } else {
    node = this._closeExpandNode
    this._lastExpandBtnType = true
  }

  if (this._expandBtn) {
    // Add a border to the collapse button
    let { isShowExpandNum, expandBtnStyle, expandBtnNumHandler } =
      this.mindMap.opt
    if (isShowExpandNum) {
      if (!expand) {
        // Add a border to the count button
        this._fillExpandNode.stroke({
          color: expandBtnStyle.strokeColor
        })
        // Count child nodes
        let count = this.sumNode(this.nodeData.children || [])
        if (typeof expandBtnNumHandler === 'function') {
          const res = expandBtnNumHandler(count, this)
          if (!isUndef(res)) {
            count = res
          }
        }
        node.text(String(count))
      } else {
        this._fillExpandNode.stroke('none')
      }
    }
    this._expandBtn.add(this._fillExpandNode).add(node)
  }
}

//  Update expand/collapse button position
function updateExpandBtnPos() {
  if (!this._expandBtn) {
    return
  }
  this.renderer.layout.renderExpandBtn(this, this._expandBtn)
}

//  Create expand/collapse button
function renderExpandBtn() {
  if (this.getChildrenLength() <= 0 || this.isRoot) {
    return
  }
  if (this._expandBtn) {
    this.group.add(this._expandBtn)
  } else {
    this._expandBtn = new G()
    this._expandBtn.on('mouseover', e => {
      e.stopPropagation()
      this._expandBtn.css({
        cursor: 'pointer'
      })
    })
    this._expandBtn.on('mouseout', e => {
      e.stopPropagation()
      this._expandBtn.css({
        cursor: 'auto'
      })
    })
    this._expandBtn.on('click', e => {
      e.stopPropagation()
      // Expand/collapse
      this.mindMap.execCommand('SET_NODE_EXPAND', this, !this.getData('expand'))
      this.mindMap.emit('expand_btn_click', this)
    })
    this._expandBtn.on('dblclick', e => {
      e.stopPropagation()
    })
    this._expandBtn.addClass('smm-expand-btn')
    this.group.add(this._expandBtn)
  }
  this._showExpandBtn = true
  this.updateExpandBtnNode()
  this.updateExpandBtnPos()
}

//  Remove expand/collapse button
function removeExpandBtn() {
  if (this._expandBtn && this._showExpandBtn) {
    this._expandBtn.remove()
    this._showExpandBtn = false
  }
}

// Show the expand/collapse button
function showExpandBtn() {
  const { alwaysShowExpandBtn, notShowExpandBtn } = this.mindMap.opt
  if (alwaysShowExpandBtn || notShowExpandBtn) return
  setTimeout(() => {
    this.renderExpandBtn()
  }, 0)
}

// Hide expand/collapse button
function hideExpandBtn() {
  const { alwaysShowExpandBtn, notShowExpandBtn } = this.mindMap.opt
  if (alwaysShowExpandBtn || this._isMouseenter || notShowExpandBtn) return
  // Hide the button on mouseout only when inactive and expanded
  let { isActive, expand } = this.getData()
  if (!isActive && expand) {
    setTimeout(() => {
      this.removeExpandBtn()
    }, 0)
  }
}

export default {
  createExpandNodeContent,
  updateExpandBtnNode,
  updateExpandBtnPos,
  renderExpandBtn,
  removeExpandBtn,
  showExpandBtn,
  hideExpandBtn,
  sumNode
}
