import { Rect } from '@svgdotjs/svg.js'

// Render the hidden placeholder element for the expand/collapse button
function renderExpandBtnPlaceholderRect() {
  // Not needed for the root node or nodes without children
  if (this.getChildrenLength() <= 0 || this.isRoot) {
    return
  }
  // Not needed when the expand button is always shown or expand/collapse buttons are hidden
  const { alwaysShowExpandBtn, notShowExpandBtn, expandBtnSize } =
    this.mindMap.opt
  if (!alwaysShowExpandBtn && !notShowExpandBtn) {
    let { width, height } = this
    if (!this._unVisibleRectRegionNode) {
      this._unVisibleRectRegionNode = new Rect()
      this._unVisibleRectRegionNode.fill({
        color: 'transparent'
      })
    }
    this.group.add(this._unVisibleRectRegionNode)
    this.renderer.layout.renderExpandBtnRect(
      this._unVisibleRectRegionNode,
      expandBtnSize,
      width,
      height,
      this
    )
  }
}

// Remove the hidden placeholder element for the expand/collapse button
function clearExpandBtnPlaceholderRect() {
  if (!this._unVisibleRectRegionNode) {
    return
  }
  this._unVisibleRectRegionNode.remove()
  this._unVisibleRectRegionNode = null
}

// Update the hidden placeholder element for the expand/collapse button
function updateExpandBtnPlaceholderRect() {
  // Layout changes require re-rendering
  if (this.needRerenderExpandBtnPlaceholderRect) {
    this.needRerenderExpandBtnPlaceholderRect = false
    this.renderExpandBtnPlaceholderRect()
  }
  // Going from no children to having children requires rendering
  if (this.getChildrenLength() > 0) {
    if (!this._unVisibleRectRegionNode) {
      this.renderExpandBtnPlaceholderRect()
    }
  } else {
    // Going from having children to none requires removal
    if (this._unVisibleRectRegionNode) {
      this.clearExpandBtnPlaceholderRect()
    }
  }
}

export default {
  renderExpandBtnPlaceholderRect,
  clearExpandBtnPlaceholderRect,
  updateExpandBtnPlaceholderRect
}
