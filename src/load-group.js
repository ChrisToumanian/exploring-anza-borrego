// Count resolved startup work, including CPU decoding. Streaming during
// gameplay stays outside these groups so it cannot reopen the title.
export function loadGroup(jobs,progress){
  let complete=0
  return Promise.all(jobs.map(async job=>{
    const value=await job
    progress?.(++complete/jobs.length)
    return value
  }))
}
