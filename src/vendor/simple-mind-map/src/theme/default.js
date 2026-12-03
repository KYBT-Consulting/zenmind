//  Default theme
export default {
  // Node padding
  paddingX: 15,
  paddingY: 5,
  // Maximum image display width
  imgMaxWidth: 200,
  // Maximum image display height
  imgMaxHeight: 100,
  // Icon size
  iconSize: 20,
  // Line width
  lineWidth: 1,
  // Line color
  lineColor: '#549688',
  // Line dash style
  lineDasharray: 'none',
  // Whether lines have a flowing effect; dashed lines only (requires the LineFlow plugin)
  lineFlow: false,
  // Duration of one flow cycle, unit: s
  lineFlowDuration: 1,
  // Whether flow goes from parent to child
  lineFlowForward: true,
  // Line style
  lineStyle: 'straight', // curve [logicalStructure, mindMap and verticalTimeline only], straight, direct [logicalStructure, mindMap, organizationStructure and verticalTimeline only]
  // For curved lines, keep root and other node line styles consistent. By default the root uses a ( shape and other nodes a { shape; when true, all use {. logicalStructure and mindMap only
  rootLineKeepSameInCurve: true,
  // For curved lines, keep the line start position consistent between root and other nodes. By default root lines start at the node center and others at the node's right (or left) side; when true, root lines also start at the right (or left) side
  rootLineStartPositionKeepSameInCurve: false,
  // Corner radius for straight lines; 0 means no rounding. logicalStructure, mindMap and verticalTimeline only
  lineRadius: 5,
  // Whether lines show a marker; only arrows are supported currently
  showLineMarker: false,
  // Summary line width
  generalizationLineWidth: 1,
  // Summary line color
  generalizationLineColor: '#549688',
  // Distance of the summary curve from the node
  generalizationLineMargin: 0,
  // Distance of the summary node from the node
  generalizationNodeMargin: 20,
  // Associative line width (default state)
  associativeLineWidth: 2,
  // Associative line color (default state)
  associativeLineColor: 'rgb(51, 51, 51)',
  // Associative line width (active state)
  associativeLineActiveWidth: 8,
  // Associative line color (active state)
  associativeLineActiveColor: 'rgba(2, 167, 240, 1)',
  // Associative line dash style
  associativeLineDasharray: '6,4',
  // Associative line text color
  associativeLineTextColor: 'rgb(51, 51, 51)',
  // Associative line text size
  associativeLineTextFontSize: 14,
  // Associative line text line height
  associativeLineTextLineHeight: 1.2,
  // Associative line text font family
  associativeLineTextFontFamily: 'system-ui, -apple-system, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif',
  // Background color
  backgroundColor: '#fafafa',
  // Background image
  backgroundImage: 'none',
  // Background repeat
  backgroundRepeat: 'no-repeat',
  // Starting position of the background image
  backgroundPosition: 'center center',
  // Background image size
  backgroundSize: 'cover',
  // Nodes use an underline-only style; logicalStructure, mindMap, catalogOrganization and organizationStructure only
  nodeUseLineStyle: false,
  // Root node style
  root: {
    shape: 'rectangle',
    fillColor: '#549688',
    fontFamily: 'system-ui, -apple-system, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif',
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
    fontStyle: 'normal',
    borderColor: 'transparent',
    borderWidth: 0,
    borderDasharray: 'none',
    borderRadius: 5,
    textDecoration: 'none',
    gradientStyle: false,
    startColor: '#549688',
    endColor: '#fff',
    startDir: [0, 0],
    endDir: [1, 0],
    // Line marker position: start or end; applies when showLineMarker is true
    lineMarkerDir: 'end',
    // Color of the rectangle shown on node hover and when active; if not set in the theme, the hoverRectColor instance option is used
    hoverRectColor: '',
    // Corner radius of the rectangle shown on node hover and when active
    hoverRectRadius: 5,
    // Text alignment
    textAlign: 'left',// right, center, justify, left
    // Image placement, relative to the whole text content
    imgPlacement: 'top', // left, right, bottom, top
    // Tag placement
    tagPlacement: 'right' // right (right of the text), bottom (below the text content)
    // The following styles can also be set on nodes to override the top-level settings
    // paddingX,
    // paddingY,
    // lineWidth,
    // lineColor,
    // lineDasharray,
    // lineFlow,
    // lineFlowDuration,
    // lineFlowForward
    // All associative line styles
  },
  // Second-level node style
  second: {
    shape: 'rectangle',
    marginX: 100,
    marginY: 40,
    fillColor: '#fff',
    fontFamily: 'system-ui, -apple-system, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif',
    color: '#565656',
    fontSize: 16,
    fontWeight: 'normal',
    fontStyle: 'normal',
    borderColor: '#549688',
    borderWidth: 1,
    borderDasharray: 'none',
    borderRadius: 5,
    textDecoration: 'none',
    gradientStyle: false,
    startColor: '#549688',
    endColor: '#fff',
    startDir: [0, 0],
    endDir: [1, 0],
    lineMarkerDir: 'end',
    hoverRectColor: '',
    hoverRectRadius: 5,
    textAlign: 'left',
    imgPlacement: 'top',
    tagPlacement: 'right'
  },
  // Third-level and deeper node style
  node: {
    shape: 'rectangle',
    marginX: 50,
    marginY: 0,
    fillColor: 'transparent',
    fontFamily: 'system-ui, -apple-system, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif',
    color: '#6a6d6c',
    fontSize: 14,
    fontWeight: 'normal',
    fontStyle: 'normal',
    borderColor: 'transparent',
    borderWidth: 0,
    borderRadius: 5,
    borderDasharray: 'none',
    textDecoration: 'none',
    gradientStyle: false,
    startColor: '#549688',
    endColor: '#fff',
    startDir: [0, 0],
    endDir: [1, 0],
    lineMarkerDir: 'end',
    hoverRectColor: '',
    hoverRectRadius: 5,
    textAlign: 'left',
    imgPlacement: 'top',
    tagPlacement: 'right'
  },
  // Summary node style
  generalization: {
    shape: 'rectangle',
    marginX: 100,
    marginY: 40,
    fillColor: '#fff',
    fontFamily: 'system-ui, -apple-system, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif',
    color: '#565656',
    fontSize: 16,
    fontWeight: 'normal',
    fontStyle: 'normal',
    borderColor: '#549688',
    borderWidth: 1,
    borderDasharray: 'none',
    borderRadius: 5,
    textDecoration: 'none',
    gradientStyle: false,
    startColor: '#549688',
    endColor: '#fff',
    startDir: [0, 0],
    endDir: [1, 0],
    hoverRectColor: '',
    hoverRectRadius: 5,
    textAlign: 'left',
    imgPlacement: 'top',
    tagPlacement: 'right'
  }
}

// Check whether theme config is unrelated to node size
const nodeSizeIndependenceList = [
  'lineWidth',
  'lineColor',
  'lineDasharray',
  'lineStyle',
  'generalizationLineWidth',
  'generalizationLineColor',
  'associativeLineWidth',
  'associativeLineColor',
  'associativeLineActiveWidth',
  'associativeLineActiveColor',
  'associativeLineTextColor',
  'associativeLineTextFontSize',
  'associativeLineTextLineHeight',
  'associativeLineTextFontFamily',
  'backgroundColor',
  'backgroundImage',
  'backgroundRepeat',
  'backgroundPosition',
  'backgroundSize',
  'rootLineKeepSameInCurve',
  'rootLineStartPositionKeepSameInCurve',
  'showLineMarker',
  'lineRadius',
  'hoverRectColor',
  'hoverRectRadius',
  'lineFlow',
  'lineFlowDuration',
  'lineFlowForward',
  'textAlign'
]
export const checkIsNodeSizeIndependenceConfig = config => {
  let keys = Object.keys(config)
  for (let i = 0; i < keys.length; i++) {
    if (
      !nodeSizeIndependenceList.find(item => {
        return item === keys[i]
      })
    ) {
      return false
    }
  }
  return true
}

// Line style
export const lineStyleProps = [
  'lineColor',
  'lineDasharray',
  'lineWidth',
  'lineMarkerDir',
  'lineFlow',
  'lineFlowDuration',
  'lineFlowForward'
]
