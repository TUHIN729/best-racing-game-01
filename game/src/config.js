// Fixed configuration for Neon Monsoon Grand Prix: the night street circuit,
// the cars, the race format and the feel of the driving. Nothing here changes
// at run time, so the same numbers shape every race and every screenshot.
export const WORLD = { width: 2600, height: 1700 };
export const ROAD_HALF = 78;
export const RACE_LAPS = 3;
export const SEED = 20261203;

// The circuit: control points of a closed street loop, driven clockwise.
// One clean loop, no overlapping straights: a long start straight, a
// hairpin up the right side, a fast top straight, a left sweeper and a
// final chicane back onto the straight.
export const TRACK_POINTS = [
  [300, 1350], [800, 1350], [1300, 1340], [1750, 1280],
  [2050, 1100], [2120, 850], [2000, 600], [1750, 450],
  [1400, 380], [1050, 360], [750, 420], [600, 580],
  [520, 800], [640, 1000], [450, 1150], [330, 1250],
];

// Four cars on the grid. The player drives COMET-7 (cyan). The other three
// are AI rivals, each with its own colour, name and driving style.
export const CARS = [
  { id: 'player', name: 'COMET-7', color: '#29e6ff', dark: '#0a7fa8', skill: 1.0, aggression: 0.5 },
  { id: 'violet', name: 'VIOLET-3', color: '#c26bff', dark: '#6d2bb0', skill: 0.97, aggression: 0.7 },
  { id: 'amber', name: 'AMBER-9', color: '#ffb02e', dark: '#a86a00', skill: 0.94, aggression: 0.55 },
  { id: 'jade', name: 'JADE-5', color: '#3dff8e', dark: '#0d8a44', skill: 0.91, aggression: 0.4 },
];

export const PHYSICS = {
  accel: 430,          // px/s^2 on the throttle
  brake: 760,          // px/s^2 on the brake
  drag: 0.00147,      // quadratic drag, 1/px: top speed ~540 px/s on the straight
  offTrackDrag: 0.005, // quadratic drag on the wet grass
  offTrackMax: 190,    // px/s cap off the asphalt
  steerRate: 2.9,      // rad/s at full lock, low speed
  steerSpeedFalloff: 0.002, // steering authority falls gently with speed
  grip: 7.5,           // how fast velocity aligns with the nose
  skidSteer: 0.55,     // steering angle where the tyres start to slide
};

// Speed shown to the player: 1 px/s reads as 0.55 km/h, so a 540 px/s
// top speed shows as about 297 km/h on the straight.
export const KMH_PER_PXS = 0.55;

export const HUD = {
  panel: 'rgba(6, 12, 24, 0.72)',
  panelEdge: 'rgba(41, 230, 255, 0.55)',
  text: '#eafcff',
  dim: '#8fb8c9',
  accent: '#29e6ff',
  warn: '#ffb02e',
};
