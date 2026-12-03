import {
  resizeImgSize,
  removeRichTextStyes,
  checkIsRichText,
  isUndef,
  createForeignObjectNode,
  addXmlns,
  generateColorByContent,
  camelCaseToHyphen,
  getNodeRichTextStyles
} from '../../../utils'
import { Image as SVGImage, SVG, A, G, Rect, Text } from '@svgdotjs/svg.js'
import iconsSvg from '../../../svg/icons'
import { noneRichTextNodeLineHeight } from '../../../constants/constant'
import {
  formatTaskDateBadge,
  getTaskDateBadgeColors,
  getTaskDateStatus
} from '../../../../../../lib/taskDates'
import {
  formatCoveyCanvasBadge,
  getCoveyQuadrantMeta,
  resolveCoveyQuadrant
} from '../../../../../../lib/coveyMatrix'

// Measure SVG text size
const measureText = (text, style) => {
  const g = new G()
  const node = new Text().text(text)
  style.text(node)
  g.add(node)
  return g.bbox()
}

// Default tag style
const defaultTagStyle = {
  radius: 3, // Corner radius of the tag rectangle
  fontSize: 12, // Font size; text height should not exceed height
  fill: '', // Background color of the tag rectangle
  height: 20, // Height of the tag rectangle
  paddingX: 8 // Horizontal padding; ignored if width is set
  //width: 30 // Width of the tag rectangle; defaults to text width + paddingX*2
}

//  Create image node
function createImgNode() {
  let img = this.getData('image')
  if (!img) {
    return
  }
  img = (this.mindMap.renderer.renderTree.data.imgMap || {})[img] || img
  const imgSize = this.getImgShowSize()
  const node = new SVGImage().load(img).size(...imgSize)
  // If a fallback image is set, load the image to check whether it fails
  const { defaultNodeImage } = this.mindMap.opt
  if (defaultNodeImage) {
    const imgEl = new Image()
    imgEl.onerror = () => {
      node.load(defaultNodeImage)
    }
    imgEl.src = img
  }
  if (this.getData('imageTitle')) {
    node.attr('title', this.getData('imageTitle'))
  }
  node.on('click', e => {
    this.mindMap.emit('node_img_click', this, node, e)
  })
  node.on('dblclick', e => {
    this.mindMap.emit('node_img_dblclick', this, e, node)
  })
  node.on('mouseenter', e => {
    this.mindMap.emit('node_img_mouseenter', this, node, e)
  })
  node.on('mouseleave', e => {
    this.mindMap.emit('node_img_mouseleave', this, node, e)
  })
  node.on('mousemove', e => {
    this.mindMap.emit('node_img_mousemove', this, node, e)
  })
  return {
    node,
    width: imgSize[0],
    height: imgSize[1]
  }
}

//  Get image display size
function getImgShowSize() {
  const { custom, width, height } = this.getData('imageSize')
  // Custom image sizes are not subject to the max size limit
  if (custom) return [width, height]
  return resizeImgSize(
    width,
    height,
    this.mindMap.themeConfig.imgMaxWidth,
    this.mindMap.themeConfig.imgMaxHeight
  )
}

//  Create icon node
function createIconNode() {
  let _data = this.getData()
  if (!_data.icon || _data.icon.length <= 0) {
    return []
  }
  // App-level view option: hide priority/progress icons (all shown by default)
  const visibility = this.mindMap.opt.tagVisibility || {}
  const hidePriority = visibility.priority === false
  const hideProgress = visibility.progress === false
  let iconSize = this.mindMap.themeConfig.iconSize
  return _data.icon
    .filter(item => {
      if (typeof item !== 'string') return true
      if (hidePriority && item.startsWith('priority_')) return false
      if (hideProgress && item.startsWith('progress_')) return false
      return true
    })
    .map(item => {
      let src = iconsSvg.getNodeIconListIcon(
        item,
        this.mindMap.opt.iconList || []
      )
      if (!src) return null
      let node = null
      // SVG icon
      if (/^<svg/.test(src)) {
        node = SVG(src)
      } else {
        // Image icon
        node = new SVGImage().load(src)
      }
      node.size(iconSize, iconSize).attr('cursor', 'pointer')
      node.on('click', e => {
        this.mindMap.emit('node_icon_click', this, item, e, node)
      })
      node.on('mouseenter', e => {
        this.mindMap.emit('node_icon_mouseenter', this, item, e, node)
      })
      node.on('mouseleave', e => {
        this.mindMap.emit('node_icon_mouseleave', this, item, e, node)
      })
      return {
        node,
        width: iconSize,
        height: iconSize
      }
    })
    .filter(Boolean)
}

// Create rich text node
function createRichTextNode(specifyText) {
  const hasCustomWidth = this.hasCustomWidth()
  let text =
    typeof specifyText === 'string' ? specifyText : this.getData('text')
  let { textAutoWrapWidth, emptyTextMeasureHeightText } = this.mindMap.opt
  textAutoWrapWidth = hasCustomWidth ? this.customTextWidth : textAutoWrapWidth
  const g = new G()
  // Create rich text structure, or reset rich text styles
  let recoverText = false
  if (this.getData('resetRichText')) {
    delete this.nodeData.data.resetRichText
    recoverText = true
  }
  if (recoverText && !isUndef(text)) {
    if (checkIsRichText(text)) {
      // If rich text, remove inline styles
      text = removeRichTextStyes(text)
    } else {
      // If not rich text, convert to rich text structure
      text = `<p>${text}</p>`
    }
    this.setData({
      text
    })
  }
  // Node's rich text style data
  const nodeTextStyleList = []
  const nodeRichTextStyles = getNodeRichTextStyles(this)
  Object.keys(nodeRichTextStyles).forEach(prop => {
    nodeTextStyleList.push([prop, nodeRichTextStyles[prop]])
  })
  // Measure text size
  if (!this.mindMap.commonCaches.measureRichtextNodeTextSizeEl) {
    this.mindMap.commonCaches.measureRichtextNodeTextSizeEl =
      document.createElement('div')
    this.mindMap.commonCaches.measureRichtextNodeTextSizeEl.style.position =
      'fixed'
    this.mindMap.commonCaches.measureRichtextNodeTextSizeEl.style.left =
      '-999999px'
    this.mindMap.el.appendChild(
      this.mindMap.commonCaches.measureRichtextNodeTextSizeEl
    )
  }
  const div = this.mindMap.commonCaches.measureRichtextNodeTextSizeEl
  // Apply the node's text styles
  nodeTextStyleList.forEach(([prop, value]) => {
    div.style[prop] = value
  })
  div.style.lineHeight = 1.2
  const html = `<div>${text}</div>`
  div.innerHTML = html
  const el = div.children[0]
  el.classList.add('smm-richtext-node-wrap')
  addXmlns(el)
  el.style.maxWidth = textAutoWrapWidth + 'px'
  if (hasCustomWidth) {
    el.style.width = this.customTextWidth + 'px'
  } else {
    el.style.width = ''
  }
  let { width, height } = el.getBoundingClientRect()
  // If the text is empty, compute a default height
  if (height <= 0) {
    div.innerHTML = `<p>${emptyTextMeasureHeightText}</p>`
    let elTmp = div.children[0]
    elTmp.classList.add('smm-richtext-node-wrap')
    height = elTmp.getBoundingClientRect().height
    div.innerHTML = html
  }
  width = Math.min(Math.ceil(width) + 1, textAutoWrapWidth) // Fix getBoundingClientRect returning an integer for elements with fractional widths, which made the width too small and wrapped the text
  height = Math.ceil(height)
  g.attr('data-width', width)
  g.attr('data-height', height)
  const foreignObject = createForeignObjectNode({
    el: div.children[0],
    width,
    height
  })
  // Apply node text styles
  // These styles are also applied to the text edit box element when editing
  const foreignObjectStyle = {
    'line-height': 1.2
  }
  nodeTextStyleList.forEach(([prop, value]) => {
    foreignObjectStyle[camelCaseToHyphen(prop)] = value
  })
  foreignObject.css(foreignObjectStyle)
  g.add(foreignObject)
  return {
    node: g,
    nodeContent: foreignObject,
    width,
    height
  }
}

//  Create text node
function createTextNode(specifyText) {
  if (this.getData('needUpdate')) {
    delete this.nodeData.data.needUpdate
  }
  // If rich text, hand off to the rich text function
  if (this.getData('richText')) {
    return this.createRichTextNode(specifyText)
  }
  const text =
    typeof specifyText === 'string' ? specifyText : this.getData('text')
  if (this.getData('resetRichText')) {
    delete this.nodeData.data.resetRichText
  }
  const g = new G()
  const fontSize = this.getStyle('fontSize', false)
  const textAlign = this.getStyle('textAlign', false)
  // Wrap long text automatically
  let textArr = []
  if (!isUndef(text)) {
    textArr = String(text).split(/\n/gim)
  }
  const { textAutoWrapWidth: maxWidth, emptyTextMeasureHeightText } =
    this.mindMap.opt
  let isMultiLine = textArr.length > 1
  textArr.forEach((item, index) => {
    let arr = item.split('')
    let lines = []
    let line = []
    while (arr.length) {
      let str = arr.shift()
      let text = [...line, str].join('')
      if (measureText(text, this.style).width <= maxWidth) {
        line.push(str)
      } else {
        lines.push(line.join(''))
        line = [str]
      }
    }
    if (line.length > 0) {
      lines.push(line.join(''))
    }
    if (lines.length > 1) {
      isMultiLine = true
    }
    textArr[index] = lines.join('\n')
  })
  textArr = textArr.join('\n').replace(/\n$/g, '').split(/\n/gim)
  textArr.forEach((item, index) => {
    // Keep trailing empty lines from taking no width
    // Also fixes this issue: https://github.com/wanglin2/mind-map/issues/1037
    if (item === '') {
      item = '﻿'
    }
    const node = new Text().text(item)
    node.addClass('smm-text-node-wrap')
    node.attr(
      'text-anchor',
      {
        left: 'start',
        center: 'middle',
        right: 'end'
      }[textAlign] || 'start'
    )
    this.style.text(node)
    node.y(
      fontSize * noneRichTextNodeLineHeight * index +
        ((noneRichTextNodeLineHeight - 1) * fontSize) / 2
    )
    g.add(node)
  })
  let { width, height } = g.bbox()
  // If the text is empty, compute a default height
  if (height <= 0) {
    const tmpNode = new Text().text(emptyTextMeasureHeightText)
    this.style.text(tmpNode)
    const tmpBbox = tmpNode.bbox()
    height = tmpBbox.height
  }
  width = Math.min(Math.ceil(width), maxWidth)
  height = Math.ceil(height)
  g.attr('data-width', width)
  g.attr('data-height', height)
  g.attr('data-ismultiLine', isMultiLine || textArr.length > 1)
  return {
    node: g,
    width,
    height
  }
}

//  Create hyperlink node
function createHyperlinkNode() {
  const { hyperlink, hyperlinkTitle } = this.getData()
  if (!hyperlink) {
    return
  }
  const { customHyperlinkJump, hyperlinkIcon } = this.mindMap.opt
  const { icon, style } = hyperlinkIcon
  const iconSize = this.getNodeIconSize('hyperlinkIcon')
  const node = new SVG().size(iconSize, iconSize)
  // Hyperlink node
  const a = new A().to(hyperlink).target('_blank')
  a.node.addEventListener('click', e => {
    if (typeof customHyperlinkJump === 'function') {
      e.preventDefault()
      customHyperlinkJump(hyperlink, this)
    }
  })
  if (hyperlinkTitle) {
    node.add(SVG(`<title>${hyperlinkTitle}</title>`))
  }
  // Add a transparent layer as the mouse hit area
  a.rect(iconSize, iconSize).fill({ color: 'transparent' })
  // Hyperlink icon
  const iconNode = SVG(icon || iconsSvg.hyperlink).size(iconSize, iconSize)
  this.style.iconNode(iconNode, style.color)
  a.add(iconNode)
  node.add(a)
  return {
    node,
    width: iconSize,
    height: iconSize
  }
}

//  Create tag node
function createTagNode() {
  const rawTagData = this.getData('tag') || []
  const startDate = this.getData('startDate')
  const endDate = this.getData('endDate')
  const startTime = this.getData('startTime')
  const endTime = this.getData('endTime')
  const coveyQuadrant = resolveCoveyQuadrant({
    urgent: this.getData('urgent'),
    important: this.getData('important'),
    quadrant: this.getData('quadrant')
  })
  // App-level view option: which badge kinds to draw on the canvas (all shown by default)
  const visibility = this.mindMap.opt.tagVisibility || {}
  const showQuadrant = visibility.quadrant !== false
  const showDate = visibility.date !== false
  const showCustom = visibility.custom !== false
  const icons = this.getData('icon') || []
  const progressIcon = Array.isArray(icons)
    ? icons.find(i => typeof i === 'string' && i.startsWith('progress_'))
    : null
  const progressNum = progressIcon
    ? parseInt(progressIcon.replace('progress_', ''), 10)
    : null

  let quadrantTagItem = null
  if (showQuadrant && coveyQuadrant) {
    const qMeta = getCoveyQuadrantMeta(coveyQuadrant)
    quadrantTagItem = {
      text: formatCoveyCanvasBadge(coveyQuadrant),
      isQuadrantBadge: true,
      style: {
        fill: qMeta.svgFill,
        radius: 4,
        fontSize: 11,
        height: 20,
        paddingX: 7
      }
    }
  }

  const dateBadgeText = formatTaskDateBadge({
    startDate,
    endDate,
    startTime,
    endTime
  })
  let dateTagItem = null
  if (showDate && dateBadgeText) {
    const status = getTaskDateStatus(
      { startDate, endDate, startTime, endTime },
      progressNum
    )
    const colors = getTaskDateBadgeColors(status)
    dateTagItem = {
      text: `📅 ${dateBadgeText}`,
      isDateBadge: true,
      style: {
        fill: colors.svgFill,
        radius: 4,
        fontSize: 11,
        height: 20,
        paddingX: 7
      }
    }
  }

  let { maxTag, tagsColorMap } = this.mindMap.opt
  tagsColorMap = tagsColorMap || {}
  const prependedBadgeCount = (quadrantTagItem ? 1 : 0) + (dateTagItem ? 1 : 0)
  const combinedTags = [
    ...(quadrantTagItem ? [quadrantTagItem] : []),
    ...(dateTagItem ? [dateTagItem] : []),
    ...(showCustom ? rawTagData.slice(0, maxTag) : [])
  ]
  if (combinedTags.length <= 0) {
    return []
  }
  const nodes = []
  combinedTags.forEach((item, index) => {
    let str = ''
    let style = {
      ...defaultTagStyle
    }
    // Older versions only supported strings
    if (typeof item === 'string') {
      str = item
    } else {
      // v0.10.3+ supports objects
      str = item.text
      style = { ...defaultTagStyle, ...item.style }
    }
    // Whether the tag width was set manually
    const hasCustomWidth = typeof style.width !== 'undefined'
    // Create container node
    const tag = new G()
    if (item && (item.isDateBadge || item.isQuadrantBadge)) {
      tag.attr('cursor', 'pointer')
    }
    tag.on('click', e => {
      if (item && item.isQuadrantBadge) {
        e?.stopPropagation?.()
        this.mindMap.emit('node_quadrant_click', this, e)
      } else if (item && item.isDateBadge) {
        e?.stopPropagation?.()
        this.mindMap.emit('node_date_click', this, e)
      } else {
        // index into the node's own tag list (quadrant/date badges are prepended)
        this.mindMap.emit('node_tag_click', this, item, index - prependedBadgeCount, tag)
      }
    })
    // Tag text
    const text = new Text().text(str)
    this.style.tagText(text, style)
    // Get text size
    const { width: textWidth, height: textHeight } = text.bbox()
    // Rectangle width
    const rectWidth = hasCustomWidth
      ? style.width
      : textWidth + style.paddingX * 2
    // Use the larger of the text and rectangle sizes as the tag size
    const maxWidth = hasCustomWidth ? Math.max(rectWidth, textWidth) : rectWidth
    const maxHeight = Math.max(style.height, textHeight)
    // Center the text
    if (hasCustomWidth) {
      text.x((maxWidth - textWidth) / 2)
    } else {
      text.x(hasCustomWidth ? 0 : style.paddingX)
    }
    text.cy(-maxHeight / 2)
    // Tag rectangle
    const rect = new Rect().size(rectWidth, style.height).cy(-maxHeight / 2)
    if (hasCustomWidth) {
      rect.x((maxWidth - rectWidth) / 2)
    }
    this.style.tagRect(rect, {
      ...style,
      fill:
        style.fill || // Prefer the node's own config
        tagsColorMap[text.node.textContent] || // Otherwise try the tagsColorMap instance option
        generateColorByContent(text.node.textContent) // Otherwise generate from the tag content
    })
    tag.add(rect).add(text)
    nodes.push({
      node: tag,
      width: maxWidth,
      height: maxHeight
    })
  })
  return nodes
}

//  Create note node
function createNoteNode() {
  if (!this.getData('note')) {
    return null
  }
  const { icon, style } = this.mindMap.opt.noteIcon
  const iconSize = this.getNodeIconSize('noteIcon')
  const node = new SVG()
    .attr('cursor', 'pointer')
    .addClass('smm-node-note')
    .size(iconSize, iconSize)
  // Transparent layer used as the mouse hit area
  node.add(new Rect().size(iconSize, iconSize).fill({ color: 'transparent' }))
  // Note icon
  const iconNode = SVG(icon || iconsSvg.note).size(iconSize, iconSize)
  this.style.iconNode(iconNode, style.color)
  node.add(iconNode)
  // Note tooltip
  if (!this.mindMap.opt.customNoteContentShow) {
    if (!this.noteEl) {
      this.noteEl = document.createElement('div')
      this.noteEl.style.cssText = `
          position: fixed;
          padding: 10px;
          border-radius: 5px;
          box-shadow: 0 2px 5px rgb(0 0 0 / 10%);
          display: none;
          background-color: #fff;
          z-index: ${this.mindMap.opt.nodeNoteTooltipZIndex}
      `
      const targetNode =
        this.mindMap.opt.customInnerElsAppendTo || document.body
      targetNode.appendChild(this.noteEl)
    }
    this.noteEl.innerText = this.getData('note')
  }
  node.on('mouseover', () => {
    const { left, top } = this.getNoteContentPosition()
    if (!this.mindMap.opt.customNoteContentShow) {
      this.noteEl.style.left = left + 'px'
      this.noteEl.style.top = top + 'px'
      this.noteEl.style.display = 'block'
    } else {
      this.mindMap.opt.customNoteContentShow.show(
        this.getData('note'),
        left,
        top,
        this
      )
    }
  })
  node.on('mouseout', () => {
    if (!this.mindMap.opt.customNoteContentShow) {
      this.noteEl.style.display = 'none'
    } else {
      this.mindMap.opt.customNoteContentShow.hide()
    }
  })
  node.on('click', e => {
    this.mindMap.emit('node_note_click', this, e, node)
  })
  node.on('dblclick', e => {
    this.mindMap.emit('node_note_dblclick', this, e, node)
  })
  return {
    node,
    width: iconSize,
    height: iconSize
  }
}

//  Create attachment node
function createAttachmentNode() {
  const { attachmentUrl, attachmentName } = this.getData()
  if (!attachmentUrl) {
    return
  }
  const iconSize = this.getNodeIconSize('attachmentIcon')
  const { icon, style } = this.mindMap.opt.attachmentIcon
  const node = new SVG().attr('cursor', 'pointer').size(iconSize, iconSize)
  if (attachmentName) {
    node.add(SVG(`<title>${attachmentName}</title>`))
  }
  // Transparent layer used as the mouse hit area
  node.add(new Rect().size(iconSize, iconSize).fill({ color: 'transparent' }))
  // Note icon
  const iconNode = SVG(icon || iconsSvg.attachment).size(iconSize, iconSize)
  this.style.iconNode(iconNode, style.color)
  node.add(iconNode)
  node.on('click', e => {
    this.mindMap.emit('node_attachmentClick', this, e, node)
  })
  node.on('contextmenu', e => {
    this.mindMap.emit('node_attachmentContextmenu', this, e, node)
  })
  return {
    node,
    width: iconSize,
    height: iconSize
  }
}

// Get node icon size
function getNodeIconSize(prop) {
  const { style } = this.mindMap.opt[prop]
  return isUndef(style.size) ? this.mindMap.themeConfig.iconSize : style.size
}

// Get where the node note is displayed
function getNoteContentPosition() {
  const iconSize = this.getNodeIconSize('noteIcon')
  const { scaleY } = this.mindMap.view.getTransformData().transform
  const iconSizeAddScale = iconSize * scaleY
  let { left, top } = this._noteData.node.node.getBoundingClientRect()
  top += iconSizeAddScale
  return {
    left,
    top
  }
}

// Measure the size of the custom node content element
function measureCustomNodeContentSize(content) {
  if (!this.mindMap.commonCaches.measureCustomNodeContentSizeEl) {
    this.mindMap.commonCaches.measureCustomNodeContentSizeEl =
      document.createElement('div')
    this.mindMap.commonCaches.measureCustomNodeContentSizeEl.style.cssText = `
      position: fixed;
      left: -99999px;
      top: -99999px;
    `
    this.mindMap.el.appendChild(
      this.mindMap.commonCaches.measureCustomNodeContentSizeEl
    )
  }
  this.mindMap.commonCaches.measureCustomNodeContentSizeEl.innerHTML = ''
  this.mindMap.commonCaches.measureCustomNodeContentSizeEl.appendChild(content)
  let rect =
    this.mindMap.commonCaches.measureCustomNodeContentSizeEl.getBoundingClientRect()
  return {
    width: rect.width,
    height: rect.height
  }
}

// Whether custom node content is used
function isUseCustomNodeContent() {
  return !!this._customNodeContent
}

export default {
  createImgNode,
  getImgShowSize,
  createIconNode,
  createRichTextNode,
  createTextNode,
  createHyperlinkNode,
  createTagNode,
  createNoteNode,
  createAttachmentNode,
  getNoteContentPosition,
  getNodeIconSize,
  measureCustomNodeContentSize,
  isUseCustomNodeContent
}
