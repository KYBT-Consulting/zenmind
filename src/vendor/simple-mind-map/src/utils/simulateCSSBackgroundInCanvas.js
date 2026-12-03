// Convert a space-separated string value to an array of numbers/units/values
const getNumberValueFromStr = value => {
  let arr = String(value).split(/\s+/)
  return arr.map(item => {
    if (/^[\d.]+/.test(item)) {
      // Number + unit
      let res = /^([\d.]+)(.*)$/.exec(item)
      return [Number(res[1]), res[2]]
    } else {
      // Single value
      return item
    }
  })
}

// Scale width
const zoomWidth = (ratio, height) => {
  // w / height = ratio
  return ratio * height
}

// Scale height
const zoomHeight = (ratio, width) => {
  // width / h = ratio
  return width / ratio
}

// Map of keywords to percentage values
const keyWordToPercentageMap = {
  left: 0,
  top: 0,
  center: 50,
  bottom: 100,
  right: 100
}

// Simulate background-size
const handleBackgroundSize = ({
  backgroundSize,
  drawOpt,
  imageRatio,
  canvasWidth,
  canvasHeight,
  canvasRatio
}) => {
  if (backgroundSize) {
    // Convert the value to an array
    let backgroundSizeValueArr = getNumberValueFromStr(backgroundSize)
    // Both values auto is the same as not setting it
    if (
      backgroundSizeValueArr[0] === 'auto' &&
      backgroundSizeValueArr[1] === 'auto'
    ) {
      return
    }
    // Value is cover
    if (backgroundSizeValueArr[0] === 'cover') {
      if (imageRatio > canvasRatio) {
        // If the image's aspect ratio exceeds the canvas's, scale the image height to the canvas height and fit the width
        drawOpt.height = canvasHeight
        drawOpt.width = zoomWidth(imageRatio, canvasHeight)
      } else {
        // Otherwise scale the image width to the canvas width and fit the height
        drawOpt.width = canvasWidth
        drawOpt.height = zoomHeight(imageRatio, canvasWidth)
      }
      return
    }
    // Value is contain
    if (backgroundSizeValueArr[0] === 'contain') {
      if (imageRatio > canvasRatio) {
        // If the image's aspect ratio exceeds the canvas's, scale the image width to the canvas width and fit the height
        drawOpt.width = canvasWidth
        drawOpt.height = zoomHeight(imageRatio, canvasWidth)
      } else {
        // Otherwise scale the image height to the canvas height and fit the width
        drawOpt.height = canvasHeight
        drawOpt.width = zoomWidth(imageRatio, canvasHeight)
      }
      return
    }
    // Image width
    let newNumberWidth = -1
    if (backgroundSizeValueArr[0]) {
      if (Array.isArray(backgroundSizeValueArr[0])) {
        // Number + unit type
        if (backgroundSizeValueArr[0][1] === '%') {
          // % unit
          drawOpt.width = (backgroundSizeValueArr[0][0] / 100) * canvasWidth
          newNumberWidth = drawOpt.width
        } else {
          // Everything else is treated as px
          drawOpt.width = backgroundSizeValueArr[0][0]
          newNumberWidth = backgroundSizeValueArr[0][0]
        }
      } else if (backgroundSizeValueArr[0] === 'auto') {
        // auto: fit to the new height using the image's original aspect ratio
        if (backgroundSizeValueArr[1]) {
          if (backgroundSizeValueArr[1][1] === '%') {
            // Height in %
            drawOpt.width = zoomWidth(
              imageRatio,
              (backgroundSizeValueArr[1][0] / 100) * canvasHeight
            )
          } else {
            // Everything else is treated as px
            drawOpt.width = zoomWidth(imageRatio, backgroundSizeValueArr[1][0])
          }
        }
      }
    }
    // Image height is set
    if (backgroundSizeValueArr[1] && Array.isArray(backgroundSizeValueArr[1])) {
      // Number + unit type
      if (backgroundSizeValueArr[1][1] === '%') {
        // Height in %
        drawOpt.height = (backgroundSizeValueArr[1][0] / 100) * canvasHeight
      } else {
        // Everything else is treated as px
        drawOpt.height = backgroundSizeValueArr[1][0]
      }
    } else if (newNumberWidth !== -1) {
      // Image height not set or auto: fit to the new width using the image's original aspect ratio
      drawOpt.height = zoomHeight(imageRatio, newNumberWidth)
    }
  }
}

// Simulate background-position
const handleBackgroundPosition = ({
  backgroundPosition,
  drawOpt,
  imgWidth,
  imgHeight,
  canvasWidth,
  canvasHeight
}) => {
  if (backgroundPosition) {
    // Convert the value to an array
    let backgroundPositionValueArr = getNumberValueFromStr(backgroundPosition)
    // Convert keywords to percentages
    backgroundPositionValueArr = backgroundPositionValueArr.map(item => {
      if (typeof item === 'string') {
        return keyWordToPercentageMap[item] !== undefined
          ? [keyWordToPercentageMap[item], '%']
          : item
      }
      return item
    })
    if (Array.isArray(backgroundPositionValueArr[0])) {
      if (backgroundPositionValueArr.length === 1) {
        // If only one value is set, the second defaults to 50%
        backgroundPositionValueArr.push([50, '%'])
      }
      // Horizontal position
      if (backgroundPositionValueArr[0][1] === '%') {
        // Unit is %
        let canvasX = (backgroundPositionValueArr[0][0] / 100) * canvasWidth
        let imgX = (backgroundPositionValueArr[0][0] / 100) * imgWidth
        // Compute the difference
        drawOpt.x = canvasX - imgX
      } else {
        // Other units default to px
        drawOpt.x = backgroundPositionValueArr[0][0]
      }
      // Vertical position
      if (backgroundPositionValueArr[1][1] === '%') {
        // Unit is %
        let canvasY = (backgroundPositionValueArr[1][0] / 100) * canvasHeight
        let imgY = (backgroundPositionValueArr[1][0] / 100) * imgHeight
        // Compute the difference
        drawOpt.y = canvasY - imgY
      } else {
        // Other units default to px
        drawOpt.y = backgroundPositionValueArr[1][0]
      }
    }
  }
}

// Simulate background-repeat
const handleBackgroundRepeat = ({
  ctx,
  image,
  backgroundRepeat,
  drawOpt,
  imgWidth,
  imgHeight,
  canvasWidth,
  canvasHeight
}) => {
  if (backgroundRepeat) {
    // Save the x and y computed in handleBackgroundPosition
    let ox = drawOpt.x
    let oy = drawOpt.y
    // Compute how many images can tile along ox and oy
    let oxRepeatNum = Math.ceil(ox / imgWidth)
    let oyRepeatNum = Math.ceil(oy / imgHeight)
    // Compute the position of the first image along ox and oy
    let oxRepeatX = ox - oxRepeatNum * imgWidth
    let oxRepeatY = oy - oyRepeatNum * imgHeight
    // Convert the value to an array
    let backgroundRepeatValueArr = getNumberValueFromStr(backgroundRepeat)
    // No handling
    if (
      backgroundRepeatValueArr[0] === 'no-repeat' ||
      (imgWidth >= canvasWidth && imgHeight >= canvasHeight)
    ) {
      return
    }
    // Tile horizontally
    if (backgroundRepeatValueArr[0] === 'repeat-x') {
      if (canvasWidth > imgWidth) {
        let x = oxRepeatX
        while (x < canvasWidth) {
          drawImage(ctx, image, {
            ...drawOpt,
            x
          })
          x += imgWidth
        }
        return true
      }
    }
    // Tile vertically
    if (backgroundRepeatValueArr[0] === 'repeat-y') {
      if (canvasHeight > imgHeight) {
        let y = oxRepeatY
        while (y < canvasHeight) {
          drawImage(ctx, image, {
            ...drawOpt,
            y
          })
          y += imgHeight
        }
        return true
      }
    }
    // Tile
    if (backgroundRepeatValueArr[0] === 'repeat') {
      let x = oxRepeatX
      while (x < canvasWidth) {
        if (canvasHeight > imgHeight) {
          let y = oxRepeatY
          while (y < canvasHeight) {
            drawImage(ctx, image, {
              ...drawOpt,
              x,
              y
            })
            y += imgHeight
          }
        }
        x += imgWidth
      }
      return true
    }
  }
}

// Draw the image according to the parameters
const drawImage = (ctx, image, drawOpt) => {
  ctx.drawImage(
    image,
    drawOpt.sx,
    drawOpt.sy,
    drawOpt.swidth,
    drawOpt.sheight,
    drawOpt.x,
    drawOpt.y,
    drawOpt.width,
    drawOpt.height
  )
}

const drawBackgroundImageToCanvas = (
  ctx,
  width,
  height,
  img,
  { backgroundSize, backgroundPosition, backgroundRepeat },
  callback = () => {}
) => {
  // Canvas aspect ratio
  let canvasRatio = width / height
  // Load image
  let image = new Image()
  image.src = img
  image.onload = () => {
    // Image width and aspect ratio
    let imgWidth = image.width
    let imgHeight = image.height
    let imageRatio = imgWidth / imgHeight
    // Draw image
    // Arguments for drawImage
    let drawOpt = {
      sx: 0,
      sy: 0,
      swidth: imgWidth,
      sheight: imgHeight,
      x: 0,
      y: 0,
      width: imgWidth,
      height: imgHeight
    }
    // Simulate background-size
    handleBackgroundSize({
      backgroundSize,
      drawOpt,
      imageRatio,
      canvasWidth: width,
      canvasHeight: height,
      canvasRatio
    })

    // Simulate background-position
    handleBackgroundPosition({
      backgroundPosition,
      drawOpt,
      imgWidth: drawOpt.width,
      imgHeight: drawOpt.height,
      imageRatio,
      canvasWidth: width,
      canvasHeight: height,
      canvasRatio
    })

    // Simulate background-repeat
    let notNeedDraw = handleBackgroundRepeat({
      ctx,
      image,
      backgroundRepeat,
      drawOpt,
      imgWidth: drawOpt.width,
      imgHeight: drawOpt.height,
      imageRatio,
      canvasWidth: width,
      canvasHeight: height,
      canvasRatio
    })

    //  Draw image
    if (!notNeedDraw) {
      drawImage(ctx, image, drawOpt)
    }

    callback()
  }
  image.onerror = e => {
    callback(e)
  }
}

export default drawBackgroundImageToCanvas
