import { fromMarkdown } from 'mdast-util-from-markdown'

const getNodeText = node => {
  let textStr = ''

  ;(node.children || []).forEach(item => {
    if (['inlineCode', 'text'].includes(item.type)) {
      textStr += item.value || ''
    } else {
      textStr += getNodeText(item)
    }
  })

  return textStr
}

// Handle lists
const handleList = node => {
  let list = []
  let walk = (arr, newArr) => {
    for (let i = 0; i < arr.length; i++) {
      let cur = arr[i]
      let node = {}
      node.data = {
        // Node content
        text: getNodeText(cur)
      }
      node.children = []
      newArr.push(node)
      if (cur.children.length > 1) {
        for (let j = 1; j < cur.children.length; j++) {
          let cur2 = cur.children[j]
          if (cur2.type === 'list') {
            walk(cur2.children, node.children)
          }
        }
      }
    }
  }
  walk(node.children, list)
  return list
}

// Convert markdown to a node tree
export const transformMarkdownTo = md => {
  const tree = fromMarkdown(md)
  let root = {
    children: []
  }
  let childrenQueue = [root.children]
  let currentChildren = root.children
  let depthQueue = [-1]
  let currentDepth = -1
  for (let i = 0; i < tree.children.length; i++) {
    let cur = tree.children[i]
    if (cur.type === 'heading') {
      if (!cur.children[0]) continue
      // Create new node
      let node = {}
      node.data = {
        // Node content
        text: getNodeText(cur)
      }
      node.children = []
      // If the current level is greater than the previous node's, it is a child
      if (cur.depth > currentDepth) {
        // Add to the previous node's children
        currentChildren.push(node)
        // Update the current stack and data
        childrenQueue.push(node.children)
        currentChildren = node.children
        depthQueue.push(cur.depth)
        currentDepth = cur.depth
      } else if (cur.depth === currentDepth) {
        // If the current level equals the previous node's, they are siblings
        // Pop the previous node
        childrenQueue.pop()
        currentChildren = childrenQueue[childrenQueue.length - 1]
        depthQueue.pop()
        currentDepth = depthQueue[depthQueue.length - 1]
        // Append to the children of the node before that
        currentChildren.push(node)
        // Update the current stack and data
        childrenQueue.push(node.children)
        currentChildren = node.children
        depthQueue.push(cur.depth)
        currentDepth = cur.depth
      } else {
        // If the current level is less than the previous node's, pop until a node with a smaller level is found
        while (depthQueue.length) {
          childrenQueue.pop()
          currentChildren = childrenQueue[childrenQueue.length - 1]
          depthQueue.pop()
          currentDepth = depthQueue[depthQueue.length - 1]
          if (currentDepth < cur.depth) {
            // Append to that node's children
            currentChildren.push(node)
            // Update the current stack and data
            childrenQueue.push(node.children)
            currentChildren = node.children
            depthQueue.push(cur.depth)
            currentDepth = cur.depth
            break
          }
        }
      }
    } else if (cur.type === 'list') {
      currentChildren.push(...handleList(cur))
    }
  }
  return root.children[0]
}
