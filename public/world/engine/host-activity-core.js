/** A covered city can receive messages even when it gets no animation frames. */
export function createHostActivity(active = true) {
  let waiting, resume
  return {
    get active() { return active },
    setActive(next) {
      active = next
      if (active && resume) {
        resume()
        waiting = resume = null
      }
    },
    async whenActive() {
      // Opening another cabinet can cover the city again before boot resumes.
      while (!active) {
        waiting ??= new Promise(resolve => { resume = resolve })
        await waiting
      }
    },
  }
}
