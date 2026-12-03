import { CONSTANTS } from '../../../constants/constant'
import { G, Rect } from '@svgdotjs/svg.js'
import { createForeignObjectNode } from '../../../utils/index'

// Return the image-to-text spacing based on image placement
function getImgTextMarin(dir, imgWidth, textWidth, imgHeight, textHeight) {
  // Spacing between image and text nodes
  const { imgTextMargin } = this.mindMap.opt
  if (dir === 'v') {
    // Vertical
    return imgHeight > 0 && textHeight > 0 ? imgTextMargin : 0
  } else {
    // Horizontal
    return imgWidth > 0 && textWidth > 0 ? imgTextMargin : 0
  }
}

// Get tag content size
function getTagContentSize(space) {
  let maxTagHeight = 0
  let width = this._tagData.reduce((sum, cur) => {
    maxTagHeight = Math.max(maxTagHeight, cur.height)
    return (sum += cur.width)
  }, 0)
  width += (this._tagData.length - 1) * space
  return {
    width,
    height: maxTagHeight
  }
}

//  Compute node size info
function getNodeRect() {
  // Custom node content
  if (this.isUseCustomNodeContent()) {
    const rect = this.measureCustomNodeContentSize(this._customNodeContent)
    return {
      width: this.hasCustomWidth() ? this.customTextWidth : rect.width,
      height: rect.height
    }
  }
  const { TAG_PLACEMENT, IMG_PLACEMENT } = CONSTANTS
  const { textContentMargin } = this.mindMap.opt
  const tagPlacement = this.getStyle('tagPlacement') || TAG_PLACEMENT.RIGHT
  const tagIsBottom = tagPlacement === TAG_PLACEMENT.BOTTOM
  const imgPlacement = this.getStyle('imgPlacement') || IMG_PLACEMENT.TOP
  // Width and height
  let imgContentWidth = 0
  let imgContentHeight = 0
  let textContentWidth = 0
  let textContentHeight = 0
  let tagContentWidth = 0
  let tagContentHeight = 0
  let spaceCount = 0
  // Has an image
  if (this._imgData) {
    imgContentWidth = this._imgData.width
    imgContentHeight = this._imgData.height
  }
  // Library prefix content
  this.mindMap.nodeInnerPrefixList.forEach(item => {
    const itemData = this[`_${item.name}Data`]
    if (itemData) {
      textContentWidth += itemData.width
      textContentHeight = Math.max(textContentHeight, itemData.height)
      spaceCount++
    }
  })
  // Custom prefix content
  if (this._prefixData) {
    textContentWidth += this._prefixData.width
    textContentHeight = Math.max(textContentHeight, this._prefixData.height)
    spaceCount++
  }
  // Icons
  if (this._iconData.length > 0) {
    textContentWidth +=
      this._iconData.reduce((sum, cur) => {
        textContentHeight = Math.max(textContentHeight, cur.height)
        return (sum += cur.width)
      }, 0) +
      (this._iconData.length - 1) * textContentMargin
    spaceCount++
  }
  // Text
  if (this._textData) {
    textContentWidth += this._textData.width
    textContentHeight = Math.max(textContentHeight, this._textData.height)
    spaceCount++
  }
  // Hyperlink
  if (this._hyperlinkData) {
    textContentWidth += this._hyperlinkData.width
    textContentHeight = Math.max(textContentHeight, this._hyperlinkData.height)
    spaceCount++
  }
  // Tags
  if (this._tagData.length > 0) {
    const { width: totalTagWidth, height: maxTagHeight } =
      this.getTagContentSize(textContentMargin)
    if (tagIsBottom) {
      // Below the text
      tagContentWidth = totalTagWidth
      tagContentHeight = maxTagHeight
    } else {
      // Otherwise to the right
      textContentWidth += totalTagWidth
      textContentHeight = Math.max(textContentHeight, maxTagHeight)
      spaceCount++
    }
  }
  // Note
  if (this._noteData) {
    textContentWidth += this._noteData.width
    textContentHeight = Math.max(textContentHeight, this._noteData.height)
    spaceCount++
  }
  // Attachment
  if (this._attachmentData) {
    textContentWidth += this._attachmentData.width
    textContentHeight = Math.max(textContentHeight, this._attachmentData.height)
    spaceCount++
  }
  // Custom suffix content
  if (this._postfixData) {
    textContentWidth += this._postfixData.width
    textContentHeight = Math.max(textContentHeight, this._postfixData.height)
    spaceCount++
  }
  // Library suffix content
  this.mindMap.nodeInnerPostfixList.forEach(item => {
    const itemData = this[`_${item.name}Data`]
    if (itemData) {
      textContentWidth += itemData.width
      textContentHeight = Math.max(textContentHeight, itemData.height)
      spaceCount++
    }
  })
  textContentWidth += (spaceCount - 1) * textContentMargin
  // Size of the text content part
  if (tagIsBottom && textContentWidth > 0 && tagContentHeight > 0) {
    this._rectInfo.textContentWidthWithoutTag = textContentWidth
    textContentWidth = Math.max(textContentWidth, tagContentWidth)
    textContentHeight = textContentHeight + textContentMargin + tagContentHeight
  }
  this._rectInfo.textContentWidth = textContentWidth
  this._rectInfo.textContentHeight = textContentHeight

  // Pure content size
  let _width = 0
  let _height = 0
  if ([IMG_PLACEMENT.TOP, IMG_PLACEMENT.BOTTOM].includes(imgPlacement)) {
    // Image above/below
    _width = Math.max(imgContentWidth, textContentWidth)
    _height =
      imgContentHeight +
      textContentHeight +
      this.getImgTextMarin('v', 0, 0, imgContentHeight, textContentHeight)
  } else {
    // Image left/right
    _width =
      imgContentWidth +
      textContentWidth +
      this.getImgTextMarin('h', imgContentWidth, textContentWidth)
    _height = Math.max(imgContentHeight, textContentHeight)
  }
  const { paddingX, paddingY } = this.getPaddingVale()
  // Compute extra padding needed by the node shape
  const { paddingX: shapePaddingX, paddingY: shapePaddingY } =
    this.shapeInstance.getShapePadding(_width, _height, paddingX, paddingY)
  this.shapePadding.paddingX = shapePaddingX
  this.shapePadding.paddingY = shapePaddingY
  // Border width; the border extends both ways from its center line, so it overflows the node
  const borderWidth = this.getBorderWidth()
  return {
    width: _width + paddingX * 2 + shapePaddingX * 2 + borderWidth,
    height: _height + paddingY * 2 + shapePaddingY * 2 + borderWidth
  }
}

//  Position node content
function layout() {
  if (!this.group) return
  // Clear previous content
  this.group.clear()
  const {
    hoverRectPadding,
    openRealtimeRenderOnNodeTextEdit,
    textContentMargin,
    addCustomContentToNode
  } = this.mindMap.opt
  // Avoid the expand/collapse button flickering while editing
  // Removed for now; it caused too many problems
  // if (
  //   openRealtimeRenderOnNodeTextEdit &&
  //   this._expandBtn &&
  //   this.getChildrenLength() > 0
  // ) {
  //   this.group.add(this._expandBtn)
  // }
  const { width, height } = this
  let { paddingX, paddingY } = this.getPaddingVale()
  const halfBorderWidth = this.getBorderWidth() / 2
  paddingX += this.shapePadding.paddingX + halfBorderWidth
  paddingY += this.shapePadding.paddingY + halfBorderWidth
  // Node shape
  this.shapeNode = this.shapeInstance.createShape()
  this.shapeNode.addClass('smm-node-shape')
  this.shapeNode.translate(halfBorderWidth, halfBorderWidth)
  this.style.shape(this.shapeNode)
  this.group.add(this.shapeNode)
  // Render a hidden rectangle used to trigger showing the expand/collapse button
  this.renderExpandBtnPlaceholderRect()
  // Create collaboration avatar node
  if (this.createUserListNode) this.createUserListNode()
  // Add a class name with the owning node id to the summary node
  if (this.isGeneralization && this.generalizationBelongNode) {
    this.group.addClass('generalization_' + this.generalizationBelongNode.uid)
  }
  // Hover and active borders
  const addHoverNode = () => {
    this.hoverNode = new Rect()
      .size(width + hoverRectPadding * 2, height + hoverRectPadding * 2)
      .x(-hoverRectPadding)
      .y(-hoverRectPadding)
    this.hoverNode.addClass('smm-hover-node')
    this.style.hoverNode(this.hoverNode, width, height)
    this.group.add(this.hoverNode)
  }
  // Use custom node content if present
  if (this.isUseCustomNodeContent()) {
    const foreignObject = createForeignObjectNode({
      el: this._customNodeContent,
      width,
      height
    })
    this.group.add(foreignObject)
    addHoverNode()
    return
  }
  const { IMG_PLACEMENT, TAG_PLACEMENT } = CONSTANTS
  const imgPlacement = this.getStyle('imgPlacement') || IMG_PLACEMENT.TOP
  const tagPlacement = this.getStyle('tagPlacement') || TAG_PLACEMENT.RIGHT
  const tagIsBottom = tagPlacement === TAG_PLACEMENT.BOTTOM
  let { textContentWidth, textContentHeight, textContentWidthWithoutTag } =
    this._rectInfo
  const textContentHeightWithTag = textContentHeight
  // If tags are shown below the text, subtract the tag height from the height of the non-tag content
  let totalTagWidth = 0
  let maxTagHeight = 0
  const hasTagContent = this._tagData && this._tagData.length > 0
  if (hasTagContent) {
    const res = this.getTagContentSize(textContentMargin)
    totalTagWidth = res.width
    maxTagHeight = res.height
    if (tagIsBottom) {
      textContentHeight -= maxTagHeight + textContentMargin
    }
  }
  // Image node
  let imgWidth = 0
  let imgHeight = 0
  if (this._imgData) {
    imgWidth = this._imgData.width
    imgHeight = this._imgData.height
    this.group.add(this._imgData.node)
    switch (imgPlacement) {
      case IMG_PLACEMENT.TOP:
        this._imgData.node.cx(width / 2).y(paddingY)
        break
      case IMG_PLACEMENT.BOTTOM:
        this._imgData.node.cx(width / 2).y(height - paddingY - imgHeight)
        break
      case IMG_PLACEMENT.LEFT:
        this._imgData.node.x(paddingX).cy(height / 2)
        break
      case IMG_PLACEMENT.RIGHT:
        this._imgData.node.x(width - paddingX - imgWidth).cy(height / 2)
        break
      default:
        break
    }
  }
  // Content node
  let textContentNested = new G()
  let textContentOffsetX = 0
  if (hasTagContent && tagIsBottom) {
    textContentOffsetX =
      textContentWidthWithoutTag < textContentWidth
        ? (textContentWidth - textContentWidthWithoutTag) / 2
        : 0
  }
  // Library prefix content
  this.mindMap.nodeInnerPrefixList.forEach(item => {
    const itemData = this[`_${item.name}Data`]
    if (itemData) {
      itemData.node
        .x(textContentOffsetX)
        .y((textContentHeight - itemData.height) / 2)
      textContentNested.add(itemData.node)
      textContentOffsetX += itemData.width + textContentMargin
    }
  })
  // Custom prefix content
  if (this._prefixData) {
    const foreignObject = createForeignObjectNode({
      el: this._prefixData.el,
      width: this._prefixData.width,
      height: this._prefixData.height
    })
    foreignObject
      .x(textContentOffsetX)
      .y((textContentHeight - this._prefixData.height) / 2)
    textContentNested.add(foreignObject)
    textContentOffsetX += this._prefixData.width + textContentMargin
  }
  // icon
  let iconNested = new G()
  if (this._iconData && this._iconData.length > 0) {
    let iconLeft = 0
    this._iconData.forEach(item => {
      item.node
        .x(textContentOffsetX + iconLeft)
        .y((textContentHeight - item.height) / 2)
      iconNested.add(item.node)
      iconLeft += item.width + textContentMargin
    })
    textContentNested.add(iconNested)
    textContentOffsetX += iconLeft
  }
  // Text
  if (this._textData) {
    const oldX = this._textData.node.attr('data-offsetx') || 0
    this._textData.node.attr('data-offsetx', textContentOffsetX)
    // Fix incorrect text position in Safari when the node has icons
    ;(this._textData.nodeContent || this._textData.node)
      .x(-oldX) // Fix the icon-to-text gap growing on each collapse/expand in non-rich-text mode when icons and multi-line text coexist
      .x(textContentOffsetX)
      .y((textContentHeight - this._textData.height) / 2)
    // With live text edit rendering on, check whether this node is being edited; if so set its opacity to 0 to hide it
    if (openRealtimeRenderOnNodeTextEdit) {
      this._textData.node.opacity(
        this.mindMap.renderer.textEdit.getCurrentEditNode() === this ? 0 : 1
      )
    }
    textContentNested.add(this._textData.node)
    textContentOffsetX += this._textData.width + textContentMargin
  }
  // Hyperlink
  if (this._hyperlinkData) {
    this._hyperlinkData.node
      .x(textContentOffsetX)
      .y((textContentHeight - this._hyperlinkData.height) / 2)
    textContentNested.add(this._hyperlinkData.node)
    textContentOffsetX += this._hyperlinkData.width + textContentMargin
  }
  // Tags
  let tagNested = new G()
  if (hasTagContent) {
    if (tagIsBottom) {
      // Tags shown below the text
      let tagLeft = 0
      this._tagData.forEach(item => {
        item.node.x(tagLeft).y((maxTagHeight - item.height) / 2)
        tagNested.add(item.node)
        tagLeft += item.width + textContentMargin
      })
      tagNested
        .x((textContentWidth - totalTagWidth) / 2)
        .y(textContentHeightWithTag - maxTagHeight)
      textContentNested.add(tagNested)
    } else {
      // Tags shown to the right of the text
      let tagLeft = 0
      this._tagData.forEach(item => {
        item.node
          .x(textContentOffsetX + tagLeft)
          .y((textContentHeight - item.height) / 2)
        tagNested.add(item.node)
        tagLeft += item.width + textContentMargin
      })
      textContentNested.add(tagNested)
      textContentOffsetX += tagLeft
    }
  }
  // Note
  if (this._noteData) {
    this._noteData.node
      .x(textContentOffsetX)
      .y((textContentHeight - this._noteData.height) / 2)
    textContentNested.add(this._noteData.node)
    textContentOffsetX += this._noteData.width + textContentMargin
  }
  // Attachment
  if (this._attachmentData) {
    this._attachmentData.node
      .x(textContentOffsetX)
      .y((textContentHeight - this._attachmentData.height) / 2)
    textContentNested.add(this._attachmentData.node)
    textContentOffsetX += this._attachmentData.width + textContentMargin
  }
  // Custom suffix content
  if (this._postfixData) {
    const foreignObject = createForeignObjectNode({
      el: this._postfixData.el,
      width: this._postfixData.width,
      height: this._postfixData.height
    })
    foreignObject
      .x(textContentOffsetX)
      .y((textContentHeight - this._postfixData.height) / 2)
    textContentNested.add(foreignObject)
    textContentOffsetX += this._postfixData.width + textContentMargin
  }
  // Library suffix content
  this.mindMap.nodeInnerPostfixList.forEach(item => {
    const itemData = this[`_${item.name}Data`]
    if (itemData) {
      itemData.node
        .x(textContentOffsetX)
        .y((textContentHeight - itemData.height) / 2)
      textContentNested.add(itemData.node)
      textContentOffsetX += itemData.width + textContentMargin
    }
  })
  this.group.add(textContentNested)
  // Whole text content
  const { width: bboxWidth, height: bboxHeight } = textContentNested.bbox()
  let translateX = 0
  let translateY = 0
  switch (imgPlacement) {
    case IMG_PLACEMENT.TOP:
      translateX = width / 2 - bboxWidth / 2
      translateY =
        paddingY + // Padding
        imgHeight + // Image height
        this.getImgTextMarin('v', 0, 0, imgHeight, textContentHeightWithTag) // Spacing from the image
      break
    case IMG_PLACEMENT.BOTTOM:
      translateX = width / 2 - bboxWidth / 2
      translateY = paddingY
      break
    case IMG_PLACEMENT.LEFT:
      translateX =
        imgWidth +
        paddingX +
        this.getImgTextMarin('h', imgWidth, textContentWidth)
      translateY = height / 2 - bboxHeight / 2
      break
    case IMG_PLACEMENT.RIGHT:
      translateX = paddingX
      translateY = height / 2 - bboxHeight / 2
      break
  }
  textContentNested.translate(translateX, translateY)
  addHoverNode()
  if (this._customContentAddToNodeAdd && this._customContentAddToNodeAdd.el) {
    const foreignObject = createForeignObjectNode(
      this._customContentAddToNodeAdd
    )
    this.group.add(foreignObject)
    if (
      addCustomContentToNode &&
      typeof addCustomContentToNode.handle === 'function'
    ) {
      addCustomContentToNode.handle({
        content: this._customContentAddToNodeAdd,
        element: foreignObject,
        node: this
      })
    }
  }
  this.mindMap.emit('node_layout_end', this)
}

export default {
  getImgTextMarin,
  getTagContentSize,
  getNodeRect,
  layout
}
