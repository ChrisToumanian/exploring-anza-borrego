import {createLoadingScreen} from './loading.js'

// Keep the title and error handling available while Three.js downloads.
const screen=createLoadingScreen()
async function start(){
  const {run}=await import('./main.js')
  screen.progress(.04)
  await run(screen.progress)
  screen.finish()
}

start().catch(error=>{
  console.error(error)
  screen.fail('Unable to load the landscape. '+(error.message||'Please reload the page.'))
})
