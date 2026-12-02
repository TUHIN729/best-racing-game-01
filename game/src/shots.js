// Screenshot scenes behind ?shot=start|race|finish|results. Each one plays
// the real rules forward from a fresh race for a fixed number of steps,
// steered by the same autopilot that drives the AI rivals, so every frame
// is what a short game really looks like and the same seed always gives
// the same frame. The player is autopiloted in these scenes too.
import { STEP, stepRace } from './physics.js';
import { allDriveInputs } from './ai.js';

const START_STEPS = 30;        // cars on the grid, countdown running
const RESULTS_LIMIT = 600;     // run until the player finishes, at most 10 min

function runUntilFinish(race) {
  const steps = Math.round(RESULTS_LIMIT / STEP);
  for (let i = 0; i < steps; i += 1) {
    stepRace(race, allDriveInputs(race), STEP);
    if (race.over) break;
  }
}

/**
 * Set `race` to the named scene and return the screen to draw over it.
 * Any other name is the start scene.
 */
export function stageShot(name, race) {
  if (name === 'race') {
    // Run until the player is halfway through lap 2, on a fast stretch
    // with the field spread out, rather than a fixed time that can land
    // in the opening chicane with everyone bunched up.
    const limit = Math.round(RESULTS_LIMIT / STEP);
    for (let i = 0; i < limit; i += 1) {
      stepRace(race, allDriveInputs(race), STEP);
      const p = race.cars[0];
      if (p.lap === 2 && p.progress > 0.5) break;
    }
    return { screen: 'racing' };
  }
  if (name === 'finish') {
    // Run until the player is on lap 3 and closing on the finish line
    // (within the last 4% of the lap), so the chequered line is in frame.
    const limit = Math.round(RESULTS_LIMIT / STEP);
    for (let i = 0; i < limit; i += 1) {
      stepRace(race, allDriveInputs(race), STEP);
      const p = race.cars[0];
      if (p.finished || (p.lap === 3 && p.progress > 0.96)) break;
    }
    return { screen: 'racing' };
  }
  if (name === 'results') {
    runUntilFinish(race);
    return { screen: race.over ? 'results' : 'racing' };
  }
  for (let i = 0; i < START_STEPS; i += 1) stepRace(race, allDriveInputs(race), STEP);
  return { screen: 'title' };
}
