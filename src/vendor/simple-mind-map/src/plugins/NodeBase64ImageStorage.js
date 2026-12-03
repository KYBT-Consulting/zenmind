import { walk, createUid } from '../utils/index'

// Change how base64 node images are stored in the data
// Store base64 images as a key map in the root node's imgMap field and keep only the key on other nodes, so the same image used by several nodes isn't stored repeatedly; plain URL images are left alone
class NodeBase64ImageStorage {
  constructor(opt) {
    this.opt = opt
    this.mindMap = opt.mindMap
    this.bindEvent()
  }

  bindEvent() {
    this.onBeforeAddHistory = this.onBeforeAddHistory.bind(this)
    this.mindMap.on('beforeAddHistory', this.onBeforeAddHistory)
  }

  unBindEvent() {
    this.mindMap.off('beforeAddHistory', this.onBeforeAddHistory)
  }

  isBase64ImgUrl(url) {
    return /^data:/.test(url)
  }

  isImageKey(url) {
    return /^smm_img_key_/.test(url)
  }

  createImageKey() {
    return 'smm_img_key_' + createUid()
  }

  onBeforeAddHistory() {
    const renderTree = this.mindMap.renderer.renderTree
    if (!renderTree) return
    let imgMap = renderTree.data.imgMap
    if (!imgMap) {
      imgMap = renderTree.data.imgMap = {}
    }
    const useIds = []

    const getImgIds = () => {
      return Object.keys(imgMap)
    }

    const getImgId = image => {
      return getImgIds().find(id => {
        return imgMap[id] === image
      })
    }

    walk(renderTree, null, node => {
      const image = node.data.image
      if (image) {
        // If it's a base64 image URL
        if (this.isBase64ImgUrl(image)) {
          // Check whether the image already exists
          const hasId = getImgId(image)
          if (hasId) {
            // If it exists, reuse the existing key
            useIds.push(hasId)
            node.data.image = hasId
          } else {
            // Otherwise generate a key and store it
            const newId = this.createImageKey()
            node.data.image = newId
            imgMap[newId] = image
            useIds.push(newId)
          }
        } else if (this.isImageKey(image)) {
          // If it's a key, collect it
          if (getImgIds().includes(image)) {
            useIds.push(image)
          }
        }
      }
    })

    // Remove images no longer referenced by any node
    getImgIds().forEach(id => {
      if (!useIds.includes(id)) {
        delete imgMap[id]
      }
    })
  }

  // Work done before the plugin is removed
  beforePluginRemove() {
    this.unBindEvent()
  }

  // Work done before the plugin is uninstalled
  beforePluginDestroy() {
    this.unBindEvent()
  }
}

NodeBase64ImageStorage.instanceName = 'nodeBase64ImageStorage'

export default NodeBase64ImageStorage
