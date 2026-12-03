//  Set data
function setData(data = {}) {
  this.mindMap.execCommand('SET_NODE_DATA', this, data)
}

//  Set text
function setText(text, richText, resetRichText) {
  this.mindMap.execCommand('SET_NODE_TEXT', this, text, richText, resetRichText)
}

//  Set image
function setImage(imgData) {
  this.mindMap.execCommand('SET_NODE_IMAGE', this, imgData)
}

//  Set icon
function setIcon(icons) {
  this.mindMap.execCommand('SET_NODE_ICON', this, icons)
}

//  Set hyperlink
function setHyperlink(link, title) {
  this.mindMap.execCommand('SET_NODE_HYPERLINK', this, link, title)
}

//  Set note
function setNote(note) {
  this.mindMap.execCommand('SET_NODE_NOTE', this, note)
}

//  Set attachment
function setAttachment(url, name) {
  this.mindMap.execCommand('SET_NODE_ATTACHMENT', this, url, name)
}

//  Set tags
function setTag(tag) {
  this.mindMap.execCommand('SET_NODE_TAG', this, tag)
}

//  Set shape
function setShape(shape) {
  this.mindMap.execCommand('SET_NODE_SHAPE', this, shape)
}

//  Change a style
function setStyle(prop, value) {
  this.mindMap.execCommand('SET_NODE_STYLE', this, prop, value)
}

//  Change multiple styles
function setStyles(style) {
  this.mindMap.execCommand('SET_NODE_STYLES', this, style)
}

export default {
  setData,
  setText,
  setImage,
  setIcon,
  setHyperlink,
  setNote,
  setAttachment,
  setTag,
  setShape,
  setStyle,
  setStyles
}
