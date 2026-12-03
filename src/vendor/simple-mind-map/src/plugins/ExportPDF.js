// import JsPDF from '../utils/jspdf'
import { PDFDocument } from 'pdf-lib'
import { readBlob } from '../utils/index'

//  Export PDF plugin; used via the Export plugin
class ExportPDF {
  //  Constructor
  constructor(opt) {
    this.mindMap = opt.mindMap
  }

  //  Export to PDF with pdf-lib
  async pdf(img) {
    return new Promise((resolve, reject) => {
      const image = new Image()
      image.onload = async () => {
        const imageWidth = image.width
        const imageHeight = image.height
        // Create a PDF page the size of the image
        const pdfDoc = await PDFDocument.create()
        const page = pdfDoc.addPage()
        page.setSize(imageWidth, imageHeight)
        // Add the image to the PDF
        const pngImage = await pdfDoc.embedPng(img)
        page.drawImage(pngImage, {
          x: 0,
          y: 0,
          width: imageWidth,
          height: imageHeight
        })
        const pdfBytes = await pdfDoc.save()
        const blob = new Blob([pdfBytes])
        const res = await readBlob(blob)
        resolve(res)
      }
      image.onerror = e => {
        reject(e)
      }
      image.src = img
    })
  }

  //  Export to PDF with jspdf
  // async pdf(name, img) {
  //   return new Promise((resolve, reject) => {
  //     const image = new Image()
  //     image.onload = () => {
  //       const imageWidth = image.width
  //       const imageHeight = image.height
  //       const pdf = new JsPDF({
  //         unit: 'px',
  //         format: [imageWidth, imageHeight],
  //         compress: true,
  //         hotfixes: ['px_scaling'],
  //         orientation: imageWidth > imageHeight ? 'landscape' : 'portrait'
  //       })
  //       pdf.addImage(img, 'PNG', 0, 0, imageWidth, imageHeight)
  //       pdf.save(name)
  //       resolve()
  //     }
  //     image.onerror = e => {
  //       reject(e)
  //     }
  //     image.src = img
  //   })
  // }
}

ExportPDF.instanceName = 'doExportPDF'

export default ExportPDF
