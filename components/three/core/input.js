/*
 * Keyboard state for first-person movement.
 *
 * This module turns keydown and keyup events into a small movement state object
 * that the engine can read every frame. It supports WASD, arrow keys, and space
 * for jump, but it does not move the player itself; movement remains in the
 * engine where collision and camera updates happen.
 *
 * Blur and dispose both reset the state. That prevents a stuck movement key when
 * the window loses focus or the component unmounts while a key is held down.
 */
const KEY_MAP = {
  KeyW: 'forward',
  ArrowUp: 'forward',
  KeyS: 'backward',
  ArrowDown: 'backward',
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
  Space: 'jump'
}

export const createKeyboardInput = (target = window) => {
  const state = {
    forward: false,
    backward: false,
    left: false,
    right: false,
    jump: false
  }

  const reset = () => {
    Object.keys(state).forEach((key) => {
      state[key] = false
    })
  }

  const onKeyDown = (event) => {
    const key = KEY_MAP[event.code]
    if (!key) return

    state[key] = true
    if (key === 'jump') {
      event.preventDefault()
    }
  }

  const onKeyUp = (event) => {
    const key = KEY_MAP[event.code]
    if (!key) return

    state[key] = false
  }

  target.addEventListener('keydown', onKeyDown)
  target.addEventListener('keyup', onKeyUp)
  target.addEventListener('blur', reset)

  const dispose = () => {
    target.removeEventListener('keydown', onKeyDown)
    target.removeEventListener('keyup', onKeyUp)
    target.removeEventListener('blur', reset)
    reset()
  }

  return { state, dispose }
}

