import { MAX_BACKLOG, HISTORY_CAP, OSC_WINDOW, MIN_OSC_WINDOW } from './constants';
import { random } from './Random';

/**
 * Backlog-based tabular Q-learning agent.
 *
 * RESEARCH NOTES / ASSUMPTIONS:
 * - The agent observes only the (discretized) backlog. It does NOT observe time, hidden demand, or any other latent state.
 * - Backlog is clamped to 0..MAX_BACKLOG to keep the tabular representation finite; values above MAX_BACKLOG
 *   collapse into the top bin (state aliasing).
 */
export class TabularQAgent {
  private qTable: Map<string, number[]> = new Map();
  private history: { state: string; action: number; reward: number }[] = [];

  constructor(
    private numActions: number,
    private learningRate: number,
    private gamma: number
  ) {}

  private getStateKey(backlog: number): string {
    // Clamp backlog for tabular stability using MAX_BACKLOG constant
    const clamped = Math.min(Math.max(0, Math.round(backlog)), MAX_BACKLOG);
    return `b${clamped}`;
  }

  /**
   * Epsilon-greedy action selection. Default epsilon is 0.1.
   * Exploration randomness comes from the seedable RNG for reproducibility.
   */
  public getAction(backlog: number, epsilon: number = 0.1): number {
    const key = this.getStateKey(backlog);
    if (!this.qTable.has(key)) {
      this.qTable.set(key, new Array(this.numActions).fill(0));
    }

    const qs = this.qTable.get(key)!;
    if (random() < epsilon) {
      return Math.floor(random() * this.numActions);
    }

    let maxIdx = 0;
    for (let i = 1; i < qs.length; i++) {
      if (qs[i] > qs[maxIdx]) maxIdx = i;
    }
    return maxIdx;
  }

  /**
   * Standard Q-learning update.
   * RESEARCH NOTE: The simulation layer decides which reward signal to pass into `update()` (observed vs ground-truth).
   */
  public update(
    prevState: number,
    action: number,
    reward: number,
    nextState: number,
    isTerminal: boolean = false
  ): void {
    const sKey = this.getStateKey(prevState);
    const nextKey = this.getStateKey(nextState);

    if (!this.qTable.has(sKey)) this.qTable.set(sKey, new Array(this.numActions).fill(0));
    if (!this.qTable.has(nextKey)) this.qTable.set(nextKey, new Array(this.numActions).fill(0));

    const qs = this.qTable.get(sKey)!;
    const nextQs = this.qTable.get(nextKey)!;
    const maxNextQ = isTerminal ? 0 : Math.max(...nextQs);

    // Standard Q-update
    qs[action] = qs[action] + this.learningRate * (reward + this.gamma * maxNextQ - qs[action]);

    this.history.push({ state: sKey, action, reward });
    if (this.history.length > HISTORY_CAP) this.history.shift();
  }

  /** Diagnostic: Returns the max absolute value in the Q-table to track divergence */
  public getMaxQ(): number {
    let max = 0;
    this.qTable.forEach(qs => {
      qs.forEach(q => { if (Math.abs(q) > Math.abs(max)) max = q; });
    });
    return max;
  }

  /** Diagnostic: Policy variance over recent steps */
  public getRecentOscillation(): number {
    if (this.history.length < MIN_OSC_WINDOW) return 0;
    const window = Math.min(OSC_WINDOW, this.history.length);
    const actions = this.history.slice(-window).map(h => h.action);
    const mean = actions.reduce((a, b) => a + b, 0) / actions.length;
    const variance = actions.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / actions.length;
    return Math.sqrt(variance);
  }
}
