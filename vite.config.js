import {defineConfig} from 'vite'

// Watch public assets so newly installed survey and sound files are served
// immediately. Ignore source downloads and build intermediates.
export default defineConfig({
  server:{watch:{ignored:['**/.cache/**'],awaitWriteFinish:{stabilityThreshold:250,pollInterval:80}}},
  optimizeDeps:{include:['three/addons/postprocessing/Pass.js','three/addons/objects/MarchingCubes.js']}
})
