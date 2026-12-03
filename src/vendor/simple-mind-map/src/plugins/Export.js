import {
  imgToDataUrl,
  downloadFile,
  readBlob,
  removeHTMLEntities,
  resizeImgSize,
  handleSelfCloseTags,
  addXmlns
} from '../utils'
import { SVG } from '@svgdotjs/svg.js'
import drawBackgroundImageToCanvas from '../utils/simulateCSSBackgroundInCanvas'
import { transformToMarkdown } from '../parse/toMarkdown'
import { ERROR_TYPES } from '../constants/constant'
import { transformToTxt } from '../parse/toTxt'

//  Export plugin
class Export {
  //  Constructor
  constructor(opt) {
    this.mindMap = opt.mindMap
  }

  //  Export
  async export(type, isDownload = true, name = 'mind-map', ...args) {
    if (this[type]) {
      const result = await this[type](name, ...args)
      if (isDownload) {
        downloadFile(result, name + '.' + type)
      }
      return result
    } else {
      return null
    }
  }

  // Create image URL conversion tasks
  createTransformImgTaskList(svg, tagName, propName, getUrlFn) {
    const imageList = svg.find(tagName)
    return imageList.map(async item => {
      const imgUlr = getUrlFn(item)
      // Already a data: URL, no conversion needed
      if (/^data:/.test(imgUlr) || imgUlr === 'none') {
        return
      }
      const imgData = await imgToDataUrl(imgUlr)
      item.attr(propName, imgData)
    })
  }

  //  Get SVG data
  async getSvgData(node) {
    let {
      exportPaddingX,
      exportPaddingY,
      errorHandler,
      resetCss,
      addContentToHeader,
      addContentToFooter,
      handleBeingExportSvg
    } = this.mindMap.opt
    let { svg, svgHTML, clipData } = this.mindMap.getSvgData({
      paddingX: exportPaddingX,
      paddingY: exportPaddingY,
      addContentToHeader,
      addContentToFooter,
      node
    })
    if (clipData) {
      clipData.paddingX = exportPaddingX
      clipData.paddingY = exportPaddingY
    }
    let svgIsChange = false
    // SVG image tags: convert image URLs to data: URLs, otherwise images are lost on export
    const task1 = this.createTransformImgTaskList(
      svg,
      'image',
      'href',
      item => {
        return item.attr('href') || item.attr('xlink:href')
      }
    )
    // HTML img tags
    const task2 = this.createTransformImgTaskList(svg, 'img', 'src', item => {
      return item.attr('src')
    })
    const taskList = [...task1, ...task2]
    try {
      await Promise.all(taskList)
    } catch (error) {
      errorHandler(ERROR_TYPES.EXPORT_LOAD_IMAGE_ERROR, error)
    }
    // With node rich text editing on, some styles must be added
    if (this.mindMap.richText) {
      const foreignObjectList = svg.find('foreignObject')
      if (foreignObjectList.length > 0) {
        foreignObjectList[0].add(SVG(`<style>${resetCss}</style>`))
        svgIsChange = true
      }
      // If math formulas are also on, insert the katex styles too
      if (this.mindMap.formula) {
        const formulaList = svg.find('.ql-formula')
        if (formulaList.length > 0) {
          const styleText = this.mindMap.formula.getStyleText()
          if (styleText) {
            const styleEl = document.createElement('style')
            styleEl.innerHTML = styleText
            addXmlns(styleEl)
            foreignObjectList[0].add(styleEl)
            svgIsChange = true
          }
        }
      }
    }
    // Custom SVG processing
    if (typeof handleBeingExportSvg === 'function') {
      svgIsChange = true
      svg = handleBeingExportSvg(svg)
    }
    // The SVG node content changed, so get the HTML string again
    if (taskList.length > 0 || svgIsChange) {
      svgHTML = svg.svg()
    }
    return {
      node: svg,
      str: svgHTML,
      clipData
    }
  }

  //   SVG to PNG
  svgToPng(
    svgSrc,
    transparent,
    clipData = null,
    fitBg = false,
    format = 'image/png'
  ) {
    const { maxCanvasSize, minExportImgCanvasScale } = this.mindMap.opt
    return new Promise((resolve, reject) => {
      const img = new Image()
      // Cross-origin images need this attribute, otherwise the canvas is tainted and can't be exported
      img.setAttribute('crossOrigin', 'anonymous')
      img.onload = async () => {
        try {
          const canvas = document.createElement('canvas')
          const dpr = Math.max(window.devicePixelRatio, minExportImgCanvasScale)
          let imgWidth = img.width
          let imgHeight = img.height
          // When cropping, add padding manually and resize the image to the actual crop area; don't forget the padding
          let paddingX = 0
          let paddingY = 0
          if (clipData) {
            paddingX = clipData.paddingX
            paddingY = clipData.paddingY
            imgWidth = clipData.width + paddingX * 2
            imgHeight = clipData.height + paddingY * 2
          }
          // Fit the background image size
          let fitBgImgWidth = 0
          let fitBgImgHeight = 0
          const { backgroundImage } = this.mindMap.themeConfig
          if (fitBg && backgroundImage && !transparent) {
            const bgImgSize = await new Promise(resolve => {
              const bgImg = new Image()
              bgImg.onload = () => {
                resolve([bgImg.width, bgImg.height])
              }
              bgImg.onerror = () => {
                resolve(null)
              }
              bgImg.src = backgroundImage
            })
            if (bgImgSize) {
              const imgRatio = imgWidth / imgHeight
              const bgRatio = bgImgSize[0] / bgImgSize[1]
              if (imgRatio > bgRatio) {
                fitBgImgWidth = imgWidth
                fitBgImgHeight = imgWidth / bgRatio
              } else {
                fitBgImgHeight = imgHeight
                fitBgImgWidth = imgHeight * bgRatio
              }
            }
          }
          // Check whether the canvas pixel limit is exceeded
          // Canvas size must be multiplied by dpr
          let canvasWidth = (fitBgImgWidth || imgWidth) * dpr
          let canvasHeight = (fitBgImgHeight || imgHeight) * dpr
          if (canvasWidth > maxCanvasSize || canvasHeight > maxCanvasSize) {
            let newWidth = null
            let newHeight = null
            if (canvasWidth > maxCanvasSize) {
              // If the width exceeds the limit, clamp it
              newWidth = maxCanvasSize
            } else if (canvasHeight > maxCanvasSize) {
              // Same for height
              newHeight = maxCanvasSize
            }
            // Compute scaled width and height
            const res = resizeImgSize(
              canvasWidth,
              canvasHeight,
              newWidth,
              newHeight
            )
            canvasWidth = res[0]
            canvasHeight = res[1]
          }
          canvas.width = canvasWidth
          canvas.height = canvasHeight
          const styleWidth = canvasWidth / dpr
          const styleHeight = canvasHeight / dpr
          canvas.style.width = styleWidth + 'px'
          canvas.style.height = styleHeight + 'px'
          const ctx = canvas.getContext('2d')
          ctx.scale(dpr, dpr)
          // Draw background
          if (!transparent) {
            await this.drawBackgroundToCanvas(ctx, styleWidth, styleHeight)
          }
          // Draw the image onto the canvas
          // Crop if there is crop data
          const fitBgLeft =
            fitBgImgWidth > 0 ? (fitBgImgWidth - imgWidth) / 2 : 0
          const fitBgTop =
            fitBgImgHeight > 0 ? (fitBgImgHeight - imgHeight) / 2 : 0
          if (clipData) {
            ctx.drawImage(
              img,
              clipData.left,
              clipData.top,
              clipData.width,
              clipData.height,
              paddingX + fitBgLeft,
              paddingY + fitBgTop,
              clipData.width,
              clipData.height
            )
          } else {
            ctx.drawImage(img, fitBgLeft, fitBgTop, imgWidth, imgHeight)
          }
          resolve(canvas.toDataURL(format))
        } catch (error) {
          reject(error)
        }
      }
      img.onerror = e => {
        reject(e)
      }
      img.src = svgSrc
    })
  }

  //  Draw the mind map background on the canvas
  drawBackgroundToCanvas(ctx, width, height) {
    return new Promise((resolve, reject) => {
      const {
        backgroundColor = '#fff',
        backgroundImage,
        backgroundRepeat = 'no-repeat',
        backgroundPosition = 'center center',
        backgroundSize = 'cover'
      } = this.mindMap.themeConfig
      // Background color
      ctx.save()
      ctx.rect(0, 0, width, height)
      ctx.fillStyle = backgroundColor
      ctx.fill()
      ctx.restore()
      // Background image
      if (backgroundImage && backgroundImage !== 'none') {
        ctx.save()
        drawBackgroundImageToCanvas(
          ctx,
          width,
          height,
          backgroundImage,
          {
            backgroundRepeat,
            backgroundPosition,
            backgroundSize
          },
          err => {
            if (err) {
              reject(err)
            } else {
              resolve()
            }
            ctx.restore()
          }
        )
      } else {
        resolve()
      }
    })
  }

  //  Draw the mind map background on the SVG
  drawBackgroundToSvg(svg) {
    return new Promise(async resolve => {
      const {
        backgroundColor = '#fff',
        backgroundImage,
        backgroundRepeat = 'repeat'
      } = this.mindMap.themeConfig
      // Background color
      svg.css('background-color', backgroundColor)
      // Background image
      if (backgroundImage && backgroundImage !== 'none') {
        const imgDataUrl = await imgToDataUrl(backgroundImage)
        svg.css('background-image', `url(${imgDataUrl})`)
        svg.css('background-repeat', backgroundRepeat)
        resolve()
      } else {
        resolve()
      }
    })
  }

  // Export as an image of the given format
  async _image(format, name, transparent = false, node = null, fitBg = false) {
    this.mindMap.renderer.textEdit.hideEditTextBox()
    this.handleNodeExport(node)
    const { str, clipData } = await this.getSvgData(node)
    const svgUrl = await this.fixSvgStrAndToBlob(str)
    const res = await this.svgToPng(
      svgUrl,
      transparent,
      clipData,
      fitBg,
      format
    )
    return res
  }

  //  Export as PNG
  /**
   * Approach 1: convert all SVG images to data: URLs, then convert
   * Approach 2: extract the SVG images and draw each onto the canvas, then convert together
   */
  async png(...args) {
    const res = await this._image('image/png', ...args)
    return res
  }

  // Export as JPG
  async jpg(...args) {
    const res = await this._image('image/jpg', ...args)
    return res
  }

  // When exporting a given node that is active, deactivate it and hide the expand/collapse button
  handleNodeExport(node) {
    if (node && node.getData('isActive')) {
      node.deactivate()
      const { alwaysShowExpandBtn, notShowExpandBtn } = this.mindMap.opt
      if (!alwaysShowExpandBtn && !notShowExpandBtn && node.getData('expand')) {
        node.removeExpandBtn()
      }
    }
  }

  //  Export as PDF
  async pdf(name, transparent = false, fitBg = false) {
    if (!this.mindMap.doExportPDF) {
      throw new Error('Please register the ExportPDF plugin')
    }
    const img = await this.png(name, transparent, null, fitBg)
    // Use the jspdf library
    // await this.mindMap.doExportPDF.pdf(name, img)
    // Use the pdf-lib library
    const res = await this.mindMap.doExportPDF.pdf(img)
    return res
  }

  // Export as XMind
  async xmind(name) {
    if (!this.mindMap.doExportXMind) {
      throw new Error('Please register the ExportXMind plugin')
    }
    const data = this.mindMap.getData()
    const blob = await this.mindMap.doExportXMind.xmind(data, name)
    const res = await readBlob(blob)
    return res
  }

  //  Export as SVG
  async svg(name) {
    this.mindMap.renderer.textEdit.hideEditTextBox()
    const { node } = await this.getSvgData()
    node.first().before(SVG(`<title>${name}</title>`))
    await this.drawBackgroundToSvg(node)
    const str = node.svg()
    const res = await this.fixSvgStrAndToBlob(str)
    return res
  }

  // Fix the SVG string and convert to blob data
  async fixSvgStrAndToBlob(str) {
    // Remove HTML entities from the string
    str = removeHTMLEntities(str)
    // Close self-closing HTML tags
    str = handleSelfCloseTags(str)
    // Convert to blob data
    const blob = new Blob([str], {
      type: 'image/svg+xml'
    })
    const res = await readBlob(blob)
    return res
  }

  //  Export as JSON
  async json(name, withConfig = true) {
    const data = this.mindMap.getData(withConfig)
    const str = JSON.stringify(data)
    const blob = new Blob([str])
    const res = await readBlob(blob)
    return res
  }

  //  Proprietary file, actually just a JSON file
  async smm(name, withConfig) {
    const res = await this.json(name, withConfig)
    return res
  }

  // Markdown file
  async md() {
    const data = this.mindMap.getData()
    const content = transformToMarkdown(data)
    const blob = new Blob([content])
    const res = await readBlob(blob)
    return res
  }

  // Text file
  async txt() {
    const data = this.mindMap.getData()
    const content = transformToTxt(data)
    const blob = new Blob([content])
    const res = await readBlob(blob)
    return res
  }
}

Export.instanceName = 'doExport'

export default Export
