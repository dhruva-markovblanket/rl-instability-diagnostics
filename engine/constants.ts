// Research-oriented constants for the simulator.
// These control tabular state-space bounds and diagnostics windows.
export const MAX_BACKLOG = 20; // backlog states are discretized to 0..MAX_BACKLOG
export const HISTORY_CAP = 100; // how many steps of history to retain in agent
export const OSC_WINDOW = 20; // window used to compute policy oscillation
export const MIN_OSC_WINDOW = 10; // minimum samples before reporting oscillation
