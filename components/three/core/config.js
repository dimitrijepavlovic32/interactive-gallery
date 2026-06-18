/*
 * Shared tuning values for the gallery engine.
 *
 * These numbers describe the authored space: room size, wall thickness, door
 * width, painting height, lighting debug flags, and how many pieces fit in a
 * room. Keeping them together makes layout changes predictable because room
 * building, player movement, painting placement, and light placement read the
 * same values.
 *
 * This is deliberately plain data. The engine owns the behavior; this file only
 * gives it stable constants to build from.
 */
export const ENGINE_CONFIG = {
  // Layout
  ROOM_SIZE: 12,
  WALL_THICKNESS: 0.4,
  ROOM_HEIGHT: 5.0,
  MAX_PAINTINGS_PER_ROOM: 6,
  MAX_SCULPTURES_PER_ROOM: 1,

  // Lighting
  LIGHT_FIXTURE_Y_OFFSET: -0.3,
  SHOW_LIGHT_DEBUG: false,
  MAX_SHADOWED_LIGHTS: 4,

  // Paintings
  PAINTING_Y: 1.85,
  NAMEPLATE_GAP: 0.18,

  // Doors
  DOOR_WIDTH: 2.3
}
