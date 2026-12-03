import { nextTick } from '.'

//  Batch execution
class BatchExecution {
  //  Constructor
  constructor() {
    this.has = {}
    this.queue = []
    this.nextTick = nextTick(this.flush, this)
  }

  //  Add task
  push(name, fn) {
    if (this.has[name]) {
      this.replaceTask(name, fn)
      return
    }
    this.has[name] = true
    this.queue.push({
      name,
      fn
    })
    this.nextTick()
  }

  // Replace task
  replaceTask(name, fn) {
    const index = this.queue.findIndex(item => {
      return item.name === name
    })
    if (index !== -1) {
      this.queue[index] = {
        name,
        fn
      }
    }
  }

  //   Run the queue
  flush() {
    let fns = this.queue.slice(0)
    this.queue = []
    fns.forEach(({ name, fn }) => {
      this.has[name] = false
      fn()
    })
  }
}

export default BatchExecution
