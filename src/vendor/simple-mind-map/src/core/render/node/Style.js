import { checkIsNodeStyleDataKey } from '../../../utils/index'

const backgroundStyleProps = [
  'backgroundColor',
  'backgroundImage',
  'backgroundRepeat',
  'backgroundPosition',
  'backgroundSize'
]

export const shapeStyleProps = [
  'gradientStyle',
  'startColor',
  'endColor',
  'startDir',
  'endDir',
  'fillColor',
  'borderColor',
  'borderWidth',
  'borderDasharray'
]

//  Style class
class Style {
  //   Set background style
  static setBackgroundStyle(el, themeConfig) {
    if (!el) return
    // Cache the container element's original style
    if (!Style.cacheStyle) {
      Style.cacheStyle = {}
      let style = window.getComputedStyle(el)
      backgroundStyleProps.forEach(prop => {
        Style.cacheStyle[prop] = style[prop]
      })
    }
    // Set new style
    let {
      backgroundColor,
      backgroundImage,
      backgroundRepeat,
      backgroundPosition,
      backgroundSize
    } = themeConfig
    el.style.backgroundColor = backgroundColor
    if (backgroundImage && backgroundImage !== 'none') {
      el.style.backgroundImage = `url(${backgroundImage})`
      el.style.backgroundRepeat = backgroundRepeat
      el.style.backgroundPosition = backgroundPosition
      el.style.backgroundSize = backgroundSize
    } else {
      el.style.backgroundImage = 'none'
    }
  }

  // Remove background style
  static removeBackgroundStyle(el) {
    if (!Style.cacheStyle) return
    backgroundStyleProps.forEach(prop => {
      el.style[prop] = Style.cacheStyle[prop]
    })
    Style.cacheStyle = null
  }

  //  Constructor
  constructor(ctx) {
    this.ctx = ctx
    // Arrow icon
    this._markerPath = null
    this._marker = null
    // Gradient background
    this._gradient = null
  }

  //  Merge styles
  merge(prop, root) {
    let themeConfig = this.ctx.mindMap.themeConfig
    let defaultConfig = null
    let useRoot = false
    if (root) {
      // Use the outermost styles
      useRoot = true
      defaultConfig = themeConfig
    } else if (this.ctx.isGeneralization) {
      // Summary node
      defaultConfig = themeConfig.generalization
    } else if (this.ctx.layerIndex === 0) {
      // Root node
      defaultConfig = themeConfig.root
    } else if (this.ctx.layerIndex === 1) {
      // Second-level node
      defaultConfig = themeConfig.second
    } else {
      // Third-level and deeper nodes
      defaultConfig = themeConfig.node
    }
    let value = ''
    // Prefer the node's own style
    if (this.getSelfStyle(prop) !== undefined) {
      value = this.getSelfStyle(prop)
    } else if (defaultConfig[prop] !== undefined) {
      // Otherwise use the style for its level
      value = defaultConfig[prop]
    } else {
      // Otherwise use the outermost style
      value = themeConfig[prop]
    }
    if (!useRoot) {
      this.addToEffectiveStyles({
        [prop]: value
      })
    }
    return value
  }

  //  Get a style value
  getStyle(prop, root) {
    return this.merge(prop, root)
  }

  //  Get its own custom style
  getSelfStyle(prop) {
    return this.ctx.getData(prop)
  }

  // Update the style data in effect for this node
  addToEffectiveStyles(styles) {
    // effectiveStyles is currently only used by the Painter plugin, so it doesn't need to be saved if that plugin isn't registered
    if (!this.ctx.mindMap.painter) return
    this.ctx.effectiveStyles = {
      ...this.ctx.effectiveStyles,
      ...styles
    }
  }

  //  Rectangle
  rect(node) {
    this.shape(node)
    node.radius(this.merge('borderRadius'))
  }

  // Shape
  shape(node) {
    const styles = {}
    shapeStyleProps.forEach(key => {
      styles[key] = this.merge(key)
    })
    if (styles.gradientStyle) {
      if (!this._gradient) {
        this._gradient = this.ctx.nodeDraw.gradient('linear')
      }
      this._gradient.update(add => {
        add.stop(0, styles.startColor)
        add.stop(1, styles.endColor)
      })
      this._gradient.from(...styles.startDir).to(...styles.endDir)
      node.fill(this._gradient)
    } else {
      node.fill({
        color: styles.fillColor
      })
    }
    // Nodes using the underline style don't render the inactive border style
    // if (
    //   !this.ctx.isRoot &&
    //   !this.ctx.isGeneralization &&
    //   this.ctx.mindMap.themeConfig.nodeUseLineStyle &&
    //   !this.ctx.getData('isActive')
    // ) {
    //   return
    // }
    node.stroke({
      color: styles.borderColor,
      width: styles.borderWidth,
      dasharray: styles.borderDasharray
    })
  }

  //  Text
  text(node) {
    const styles = {
      color: this.merge('color'),
      fontFamily: this.merge('fontFamily'),
      fontSize: this.merge('fontSize'),
      fontWeight: this.merge('fontWeight'),
      fontStyle: this.merge('fontStyle'),
      textDecoration: this.merge('textDecoration')
    }
    node
      .fill({
        color: styles.color
      })
      .css({
        'font-family': styles.fontFamily,
        'font-size': styles.fontSize + 'px',
        'font-weight': styles.fontWeight,
        'font-style': styles.fontStyle,
        'text-decoration': styles.textDecoration
      })
  }

  //  HTML text node
  domText(node, fontSizeScale = 1) {
    const styles = {
      color: this.merge('color'),
      fontFamily: this.merge('fontFamily'),
      fontSize: this.merge('fontSize'),
      fontWeight: this.merge('fontWeight'),
      fontStyle: this.merge('fontStyle'),
      textDecoration: this.merge('textDecoration'),
      textAlign: this.merge('textAlign')
    }
    node.style.color = styles.color
    node.style.textDecoration = styles.textDecoration
    node.style.fontFamily = styles.fontFamily
    node.style.fontSize = styles.fontSize * fontSizeScale + 'px'
    node.style.fontWeight = styles.fontWeight || 'normal'
    node.style.fontStyle = styles.fontStyle
    node.style.textAlign = styles.textAlign
  }

  //  Tag text
  tagText(node, style) {
    node
      .fill({
        color: '#fff'
      })
      .css({
        'font-size': style.fontSize + 'px'
      })
  }

  //  Tag rectangle
  tagRect(node, style) {
    node.fill({
      color: style.fill
    })
    if (style.radius) {
      node.radius(style.radius)
    }
  }

  //  Built-in icon
  iconNode(node, color) {
    node.attr({
      fill: color || this.merge('color')
    })
  }

  //  Lines
  line(line, { width, color, dasharray } = {}, enableMarker, childNode) {
    const { customHandleLine } = this.ctx.mindMap.opt
    if (typeof customHandleLine === 'function') {
      customHandleLine(this.ctx, line, { width, color, dasharray })
    }
    line.stroke({ color, dasharray, width }).fill({ color: 'none' })
    // Arrows can be shown
    if (enableMarker) {
      const showMarker = this.merge('showLineMarker', true)
      const childNodeStyle = childNode.style
      // Show arrow
      if (showMarker) {
        // Create the child node arrow marker
        childNodeStyle._marker =
          childNodeStyle._marker || childNodeStyle.createMarker()
        // Set styles
        childNodeStyle._markerPath.stroke({ color }).fill({ color })
        // The arrow position may change, so remove it first
        line.attr('marker-start', '')
        line.attr('marker-end', '')
        const dir = childNodeStyle.merge('lineMarkerDir')
        line.marker(dir, childNodeStyle._marker)
      } else if (childNodeStyle._marker) {
        // If arrows aren't shown, remove the child node's arrow marker
        line.attr('marker-start', '')
        line.attr('marker-end', '')
        childNodeStyle._marker.remove()
        childNodeStyle._marker = null
      }
    }
  }

  // Create arrow
  createMarker() {
    return this.ctx.lineDraw.marker(20, 20, add => {
      add.ref(8, 5)
      add.size(20, 20)
      add.attr('markerUnits', 'userSpaceOnUse')
      add.attr('orient', 'auto-start-reverse')
      this._markerPath = add.path('M0,0 L2,5 L0,10 L10,5 Z')
    })
  }

  //  Summary line
  generalizationLine(node) {
    node
      .stroke({
        width: this.merge('generalizationLineWidth', true),
        color: this.merge('generalizationLineColor', true)
      })
      .fill({ color: 'none' })
  }

  //  Expand/collapse button
  iconBtn(node, node2, fillNode) {
    let { color, fill, fontSize, fontColor } = this.ctx.mindMap.opt
      .expandBtnStyle || {
      color: '#808080',
      fill: '#fff',
      fontSize: 12,
      strokeColor: '#333333',
      fontColor: '#333333'
    }
    node.fill({ color: color })
    node2.fill({ color: color })
    fillNode.fill({ color: fill })
    if (this.ctx.mindMap.opt.isShowExpandNum) {
      node.attr({ 'font-size': fontSize + 'px', 'font-color': fontColor })
    }
  }

  // Whether a custom style is set
  hasCustomStyle() {
    let res = false
    Object.keys(this.ctx.getData()).forEach(item => {
      if (checkIsNodeStyleDataKey(item)) {
        res = true
      }
    })
    return res
  }

  // Get the custom style
  getCustomStyle() {
    const customStyle = {}
    Object.keys(this.ctx.getData()).forEach(item => {
      if (checkIsNodeStyleDataKey(item)) {
        customStyle[item] = this.ctx.getData(item)
      }
    })
    return customStyle
  }

  // Hover and active node
  hoverNode(node) {
    const hoverRectColor =
      this.merge('hoverRectColor') || this.ctx.mindMap.opt.hoverRectColor
    const hoverRectRadius = this.merge('hoverRectRadius')
    node.radius(hoverRectRadius).fill('none').stroke({
      color: hoverRectColor
    })
  }

  // Action when the owning node is deleted
  onRemove() {
    if (this._marker) {
      this._marker.remove()
      this._marker = null
    }
    if (this._markerPath) {
      this._markerPath.remove()
      this._markerPath = null
    }
    if (this._gradient) {
      this._gradient.remove()
      this._gradient = null
    }
  }
}

Style.cacheStyle = null

export default Style
