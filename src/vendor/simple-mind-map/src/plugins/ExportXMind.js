import xmind from '../parse/xmind'

//  Export XMind plugin; used via the Export plugin
class ExportXMind {
  //  Constructor
  constructor(opt) {
    this.mindMap = opt.mindMap
  }

  // Export XMind
  async xmind(data, name) {
    const zipData = await xmind.transformToXmind(data, name)
    return zipData
  }

  // Get parser
  getXmind() {
    return xmind
  }
}

ExportXMind.instanceName = 'doExportXMind'

export default ExportXMind
