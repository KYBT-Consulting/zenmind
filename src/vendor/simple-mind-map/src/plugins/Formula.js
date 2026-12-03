import katex from 'katex'
import Quill from 'quill'
import { getChromeVersion, htmlEscape } from '../utils/index'
import { getBaseStyleText, getFontStyleText } from './FormulaStyle'

let extended = false
const QuillFormula = Quill.import('formats/formula')

// Math formula support plugin
// Available in rich text mode
class Formula {
  //  Constructor
  constructor(opt) {
    this.opt = opt
    this.mindMap = opt.mindMap
    window.katex = katex
    this.init()
    this.config = this.getKatexConfig()
    this.cssEl = null
    this.addStyle()
    this.extendQuill()
    this.onDestroy = this.onDestroy.bind(this)
    this.mindMap.on('beforeDestroy', this.onDestroy)
  }

  onDestroy() {
    const instanceCount = Object.getPrototypeOf(this.mindMap).constructor
      .instanceCount
    // If the number of mind map instances drops to 0, restore the defaults
    if (instanceCount <= 1) {
      extended = false
      Quill.register('formats/formula', QuillFormula, true)
    }
  }

  init() {
    if (this.mindMap.opt.enableEditFormulaInRichTextEdit) {
      this.mindMap.opt.transformRichTextOnEnterEdit =
        this.latexRichToText.bind(this)
      this.mindMap.opt.beforeHideRichTextEdit = this.formatLatex.bind(this)
    }
  }

  // Get katex config
  getKatexConfig() {
    const config = {
      throwOnError: false,
      errorColor: '#f00',
      output: 'mathml' // Output only the formula by default
    }
    let { getKatexOutputType } = this.mindMap.opt
    getKatexOutputType =
      getKatexOutputType ||
      function () {
        // On Chromium below 100, mathml output doesn't render formulas correctly
        const chromeVersion = getChromeVersion()
        if (chromeVersion && chromeVersion <= 100) {
          return 'html'
        }
      }
    const output = getKatexOutputType() || 'mathml'
    config.output = ['mathml', 'html'].includes(output) ? output : 'mathml'
    return config
  }

  // Modify the formula format tool
  extendQuill() {
    if (extended) return
    extended = true

    const self = this

    class CustomFormulaBlot extends QuillFormula {
      static create(value) {
        let node = super.create(value)
        if (typeof value === 'string') {
          katex.render(value, node, self.config)
          node.setAttribute('data-value', htmlEscape(value))
        }
        return node
      }
    }

    Quill.register('formats/formula', CustomFormulaBlot, true)
  }

  getStyleText() {
    const { katexFontPath } = this.mindMap.opt
    let text = ''
    if (this.config.output === 'html') {
      text = getFontStyleText(katexFontPath)
    }
    text += getBaseStyleText()
    return text
  }

  addStyle() {
    this.cssEl = document.createElement('style')
    this.cssEl.type = 'text/css'
    this.cssEl.innerHTML = this.getStyleText()
    document.head.appendChild(this.cssEl)
  }

  removeStyle() {
    document.head.removeChild(this.cssEl)
  }

  // Insert the given formula into the given nodes
  insertFormulaToNode(node, formula) {
    const richTextPlugin = this.mindMap.richText
    richTextPlugin.showEditText({ node })
    const quill = richTextPlugin.quill
    let index = quill.getLength() - 1
    // Keep the formula from running into the preceding text
    if (index > 0 && !/\s/.test(quill.getText(index - 1, 1))) {
      quill.insertText(index, ' ')
      index++
    }
    quill.insertEmbed(index, 'formula', formula)
    richTextPlugin.hideEditText([node])
  }

  // Convert formula rich text to formula source
  latexRichToText(nodeText) {
    if (nodeText.indexOf('class="ql-formula"') !== -1) {
      const parser = new DOMParser()
      const doc = parser.parseFromString(nodeText, 'text/html')
      const els = doc.getElementsByClassName('ql-formula')
      for (const el of els)
        nodeText = nodeText.replace(
          el.outerHTML,
          `$${el.getAttribute('data-value')}$`
        )
      // With live rendering on, converting formulas to source affects node size, so emit an event to trigger rendering
      if (this.mindMap.opt.openRealtimeRenderOnNodeTextEdit) {
        setTimeout(() => {
          this.mindMap.emit('node_text_edit_change', {
            node: this.mindMap.richText.node,
            text: this.mindMap.richText.getEditText(),
            richText: true
          })
        }, 0)
      }
    }
    return nodeText
  }

  // Update quill content with formatted latex string content: input $*****$
  formatLatex(richText) {
    const contents = richText.quill.getContents()
    const ops = contents.ops
    let mod = false
    for (let i = ops.length - 1; i >= 0; i--) {
      const op = ops[i]
      const insert = op.insert
      if (insert && typeof insert !== 'object' && insert !== '\n') {
        if (/\$.+?\$/g.test(insert)) {
          const m = [...insert.matchAll(/\$.+?\$/g)]
          const arr = insert.split(/\$.+?\$/g)
          for (let j = m.length - 1; j >= 0; j--) {
            const exp = m[j] && m[j][0] ? m[j][0].slice(1, -1) || null : null // Expression between $...$
            if (exp !== null && exp.trim().length > 0) {
              const isLegal = this.checkFormulaIsLegal(exp)
              if (isLegal) {
                arr.splice(j + 1, 0, { insert: { formula: exp } }) // Insert after the corresponding position
                mod = true
              } else {
                arr.splice(j + 1, 0, '')
              }
            } else arr.splice(j + 1, 0, '') // Placeholder when the expression is empty
          }
          while (arr.length > 0) {
            let v = arr.pop()
            if (typeof v === 'string') {
              if (v.length < 1) continue
              v = { insert: v }
            }
            v['attributes'] = ops[i]['attributes']
            ops.splice(i + 1, 0, v)
          }
          ops.splice(i, 1) // Remove the original string
        }
      }
    }
    if (mod) richText.quill.setContents(contents)
  }

  checkFormulaIsLegal(str) {
    try {
      katex.renderToString(str)
      return true
    } catch (e) {
      return false
    }
  }

  // Work done before the plugin is removed
  beforePluginRemove() {
    this.removeStyle()
    this.mindMap.off('beforeDestroy', this.onDestroy)
  }

  // Work done before the plugin is uninstalled
  beforePluginDestroy() {
    this.removeStyle()
    this.mindMap.off('beforeDestroy', this.onDestroy)
  }
}

Formula.instanceName = 'formula'

export default Formula
