/*
 * Sculpture catalogue for pedestal pieces.
 *
 * Each sculpture definition links a type, pedestal size, geometry settings, and
 * shader pair. The engine reads this list to create the procedural sculptures and
 * lay them out through the rooms without hardcoding each piece in the main setup.
 *
 * The shader sources live in assets/shaders, but their authored parameters live
 * here. That keeps sculpture art direction close to the object definition while
 * preserving the reusable shader files.
 */
import sphereVert from '../../../assets/shaders/sphere.vert.glsl?raw'
import sphereFrag from '../../../assets/shaders/sphere.frag.glsl?raw'
import twistVert from '../../../assets/shaders/twist.vert.glsl?raw'
import twistFrag from '../../../assets/shaders/twist.frag.glsl?raw'
import alienCoreVert from '../../../assets/shaders/alien_core.vert.glsl?raw'
import alienCoreFrag from '../../../assets/shaders/alien_core.frag.glsl?raw'

export const SCULPTURE_DEFINITIONS = [
  {
    key: 'signal-sphere',
    type: 'sphere',
    pedestal: {
      width: 1.2,
      height: 0.8,
      depth: 1.2
    },
    sculpture: {
      radius: 0.5,
      yOffset: 0.15
    },
    shaders: {
      vertex: sphereVert,
      fragment: sphereFrag
    }
  },
  {
    key: 'twist-cube',
    type: 'twistCube',
    pedestal: {
      width: 1.2,
      height: 0.8,
      depth: 1.2
    },
    sculpture: {
      size: 0.75,
      height: 1.6,
      twist: 1.4,
      yOffset: 0.15
    },
    shaders: {
      vertex: twistVert,
      fragment: twistFrag
    }
  },
  {
    key: 'alien-core',
    type: 'alienCore',
    pedestal: {
      width: 1.32,
      height: 0.84,
      depth: 1.32
    },
    sculpture: {
      radius: 0.62,
      widthSegments: 112,
      heightSegments: 72,
      height: 1.68,
      pulse: 1.25,
      yOffset: 0.28
    },
    shaders: {
      vertex: alienCoreVert,
      fragment: alienCoreFrag
    }
  }
]
