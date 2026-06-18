/*
 * Global scene setup.
 *
 * This creates the Three.js Scene, background color, exponential fog, and cheap
 * scene-wide lighting. Room point lights handle the strong local illumination;
 * the lights here just provide ambient shape so deep corners and sculpture forms
 * do not fall completely black.
 *
 * Keeping atmosphere here gives the engine a clean scene object to add rooms,
 * paintings, and sculptures into. It also makes the overall gallery mood easy to
 * adjust from one place.
 */
import {
  AmbientLight,
  Color,
  DirectionalLight,
  FogExp2,
  HemisphereLight,
  Scene
} from 'three'

const BACKGROUND_COLOR = '#1a2335'
const FOG_DENSITY = 0.014

export const createScene = () => {
  const scene = new Scene()
  scene.background = new Color(BACKGROUND_COLOR)
  scene.fog = new FogExp2(BACKGROUND_COLOR, FOG_DENSITY)

  const hemi = new HemisphereLight('#e8edff', '#10182b', 1.6)
  hemi.position.set(0, 18, 0)

  const dir = new DirectionalLight('#ffffff', 2.2)
  dir.position.set(6, 18, 4)

  const fill = new AmbientLight('#f5f7ff', 0.7)

  scene.add(hemi, dir, fill)
  return scene
}
