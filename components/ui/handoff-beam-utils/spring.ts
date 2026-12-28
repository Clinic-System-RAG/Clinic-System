export interface SpringConfig {
  stiffness: number;
  damping: number;
  mass: number;
}

export interface SpringState {
  x: number;
  v: number;
}

/** Advances a damped harmonic oscillator one timestep using semi-implicit Euler. */
export function stepSpring(
  state: SpringState,
  target: number,
  config: SpringConfig,
  dt: number,
) {
  if (dt <= 0) return;
  const clampedDt = Math.min(dt, 0.05);
  const force = -config.stiffness * (state.x - target);
  const dampingForce = -config.damping * state.v;
  const accel = (force + dampingForce) / Math.max(0.001, config.mass);
  state.v += accel * clampedDt;
  state.x += state.v * clampedDt;
}
