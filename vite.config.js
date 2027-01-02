import {defineConfig} from 'vite'
import manifest from './package.json' with {type:'json'}

// Watch public assets so newly installed survey and sound files are served
// immediately. Ignore source downloads and build intermediates.
export default defineConfig({
  define:{'import.meta.env.VITE_GAME_VERSION':JSON.stringify(manifest.version)},
  server:{watch:{ignored:['**/.cache/**'],awaitWriteFinish:{stabilityThreshold:250,pollInterval:80}}},
  optimizeDeps:{include:['three/addons/postprocessing/Pass.js','three/addons/objects/MarchingCubes.js','three/addons/utils/BufferGeometryUtils.js']}
})
