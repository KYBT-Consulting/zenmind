import * as Y from 'yjs'
import { WebrtcProvider } from 'y-webrtc'
import {
  isSameObject,
  simpleDeepClone,
  getType,
  isUndef,
  transformTreeDataToObject,
  transformObjectToTreeData
} from '../utils/index'

// Collaboration plugin
class Cooperate {
  constructor(opt) {
    this.opt = opt
    this.mindMap = opt.mindMap
    // yjs document
    this.ydoc = new Y.Doc()
    // Shared data
    this.ymap = null
    // Connection provider
    this.provider = null
    // Awareness data
    this.awareness = null
    this.currentAwarenessData = []
    this.waitNodeUidMap = {} // Nodes with these uids haven't finished rendering
    // Current mind map data as a flat object
    this.currentData = null
    // User info
    this.userInfo = null
    // Whether the mind map data is being reset
    this.isSetData = false
    // Bind events
    this.bindEvent()
    // Handle mind map data passed in at instantiation
    if (this.mindMap.opt.data) {
      this.initData(this.mindMap.opt.data)
    }
  }

  // Initialize data
  initData(data) {
    data = simpleDeepClone(data)
    // Unbind the old data
    if (this.ymap) {
      this.ymap.unobserve(this.onObserve)
    }
    // Create shared data
    this.ymap = this.ydoc.getMap()
    // Convert the mind map tree to a flat object
    this.currentData = transformTreeDataToObject(data)
    // Add mind map data to the shared data
    Object.keys(this.currentData).forEach(uid => {
      this.ymap.set(uid, this.currentData[uid])
    })
    // Listen for data sync
    this.onObserve = this.onObserve.bind(this)
    this.ymap.observe(this.onObserve)
  }

  // Get the yjs doc instance
  getDoc() {
    return this.ydoc
  }

  // Set connection provider
  setProvider(provider, webrtcProviderConfig = {}) {
    const { roomName, signalingList, ...otherConfig } = webrtcProviderConfig
    this.provider =
      provider ||
      new WebrtcProvider(roomName, this.ydoc, {
        signaling: signalingList,
        ...otherConfig
      })
    this.awareness = this.provider.awareness

    // Listen for awareness sync events
    this.onAwareness = this.onAwareness.bind(this)
    this.awareness.on('change', this.onAwareness)
  }

  // Bind events
  bindEvent() {
    // Listen for mind map changes
    this.onDataChange = this.onDataChange.bind(this)
    this.mindMap.on('data_change', this.onDataChange)

    // Listen for mind map node active events
    this.onNodeActive = this.onNodeActive.bind(this)
    this.mindMap.on('node_active', this.onNodeActive)

    // Listen for mind map render complete events
    this.onNodeTreeRenderEnd = this.onNodeTreeRenderEnd.bind(this)
    this.mindMap.on('node_tree_render_end', this.onNodeTreeRenderEnd)

    // Listen for set mind map data events
    this.onSetData = this.onSetData.bind(this)
    this.mindMap.on('set_data', this.onSetData)
  }

  // Unbind events
  unBindEvent() {
    if (this.ymap) {
      this.ymap.unobserve(this.onObserve)
    }
    this.mindMap.off('data_change', this.onDataChange)
    this.mindMap.off('node_active', this.onNodeActive)
    this.mindMap.off('node_tree_render_end', this.onNodeTreeRenderEnd)
    this.mindMap.off('set_data', this.onSetData)
    this.ydoc.destroy()
  }

  // Handle data sync by updating the current mind map
  onObserve(event) {
    const data = event.target.toJSON()
    // Return if the data hasn't changed
    if (isSameObject(data, this.currentData)) return
    this.currentData = data
    // Convert flat object to tree
    const res = transformObjectToTreeData(data)
    if (!res) return
    // Update the mind map canvas
    this.mindMap.updateData(res)
  }

  // Handle changes to the current mind map and trigger sync
  onDataChange(data) {
    if (this.isSetData) {
      this.isSetData = false
      return
    }
    const res = transformTreeDataToObject(data)
    this.updateChanges(res)
  }

  // Find the changes
  updateChanges(data) {
    const { beforeCooperateUpdate } = this.mindMap.opt
    const oldData = this.currentData
    this.currentData = data
    this.ydoc.transact(() => {
      // Find added or modified nodes
      const createOrUpdateList = []
      Object.keys(data).forEach(uid => {
        // Added, or existing with changed data
        if (!oldData[uid] || !isSameObject(oldData[uid], data[uid])) {
          createOrUpdateList.push({
            uid,
            data: data[uid],
            oldData: oldData[uid]
          })
        }
      })
      if (beforeCooperateUpdate && createOrUpdateList.length > 0) {
        beforeCooperateUpdate({
          type: 'createOrUpdate',
          list: createOrUpdateList,
          data
        })
      }
      createOrUpdateList.forEach(item => {
        this.ymap.set(item.uid, item.data)
      })
      // Find deleted nodes
      const deleteList = []
      Object.keys(oldData).forEach(uid => {
        if (!data[uid]) {
          deleteList.push({ uid, data: oldData[uid] })
        }
      })
      if (beforeCooperateUpdate && deleteList.length > 0) {
        beforeCooperateUpdate({
          type: 'delete',
          list: deleteList
        })
      }
      deleteList.forEach(item => {
        this.ymap.delete(item.uid)
      })
    })
  }

  // Trigger awareness sync after node active state changes
  onNodeActive(node, nodeList) {
    if (this.userInfo) {
      this.awareness.setLocalStateField(this.userInfo.name, {
        // User info
        userInfo: {
          ...this.userInfo
        },
        // ids of currently active nodes
        nodeIdList: nodeList.map(item => {
          return item.uid
        })
      })
    }
  }

  // Node tree render complete event
  onNodeTreeRenderEnd() {
    Object.keys(this.waitNodeUidMap).forEach(uid => {
      const node = this.mindMap.renderer.findNodeByUid(uid)
      if (node) {
        node.addUser(this.waitNodeUidMap[uid])
      }
    })
    this.waitNodeUidMap = {}
  }

  // Listen for mind map data reset events
  onSetData(data) {
    this.isSetData = true
    this.initData(data)
  }

  // Set user info
  /**
   * {
   *    id: '',     // Required: unique user id
   *    name: '',   // User name. Pass name or avatar; if both are passed, avatar is shown
   *    avatar: '', // User avatar
   *    color: ''   // Without an avatar, the first character of the name is shown in white in a circle whose color is set by this field
   * }
   **/
  setUserInfo(userInfo) {
    if (
      getType(userInfo) !== 'Object' ||
      isUndef(userInfo.id) ||
      (isUndef(userInfo.name) && isUndef(userInfo.avatar))
    )
      return
    this.userInfo = userInfo || null
  }

  // Listen for awareness sync events
  onAwareness() {
    const walk = (list, callback) => {
      list.forEach(value => {
        const userName = Object.keys(value)[0]
        if (!userName) return
        const data = value[userName]
        const userInfo = data.userInfo
        const nodeIdList = data.nodeIdList
        nodeIdList.forEach(uid => {
          const node = this.mindMap.renderer.findNodeByUid(uid)
          callback(uid, node, userInfo)
        })
      })
    }
    // Clear previous data
    walk(this.currentAwarenessData, (uid, node, userInfo) => {
      if (node) {
        node.removeUser(userInfo)
      }
    })
    // Set current data
    const data = Array.from(this.awareness.getStates().values())
    this.currentAwarenessData = data
    this.waitNodeUidMap = {}
    walk(data, (uid, node, userInfo) => {
      // Don't show yourself
      if (userInfo.id === this.userInfo.id) return
      if (node) {
        node.addUser(userInfo)
      } else {
        this.waitNodeUidMap[uid] = userInfo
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

Cooperate.instanceName = 'cooperate'

export default Cooperate
