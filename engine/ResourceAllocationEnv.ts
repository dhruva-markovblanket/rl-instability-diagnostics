import { EnvState } from '../types';
import { random } from './Random';

/**
 * ResourceAllocationEnv: A discrete-time backlog / capacity system.
 *
 * RESEARCH NOTES / ASSUMPTIONS (explicit):
 * - Observation model: the agent only observes `observedBacklog` (a discretized backlog).
 *   The agent does NOT observe hidden demand or time. This is an explicit partial
 *   observability choice to study Markov vs non-Markov behavior.
 * - Reward delay semantics: the environment emits a true reward `R_t` at time t and
 *   holds it for `delay` steps in `rewardQueue`. The simulator intentionally
 *   provides the (possibly delayed) observed reward signal back to the agent as
 *   part of the experiment -- i.e., R_t may be applied to S_t (not S_{t-k}).
 *   This deliberate mismatch is the source of the instability studied here.
 * - Backlog discretization/clamping happens at the agent level (see `TabularQAgent`).
 */
export class ResourceAllocationEnv {
  private backlog: number = 0;
  private timeStep: number = 0;
  private demandHistory: number[] = [];
  private rewardQueue: { value: number; releaseStep: number }[] = [];

  constructor(private delay: number, private noise: number) {}

  public step(action: number): { obs: EnvState; delayedReward: number; trueReward: number } {
    // 1. Determine Hidden Demand (Sinusoidal with noise)
    const demand = 5 + 3 * Math.sin(this.timeStep / 5.0) + (random() - 0.5) * this.noise;
    this.demandHistory.push(demand);

    // 2. Update Dynamics
    const previousBacklog = this.backlog;
    this.backlog = Math.max(0, previousBacklog + demand - action);

    // 3. Calculate Immediate (True) Reward
    // High backlog is penalized, excess capacity is slightly penalized
    const trueReward = -(this.backlog * 0.5) - (action * 0.1);

    // 4. Handle Reward Delay
    // We push with releaseStep = current timeStep + delay.
    this.rewardQueue.push({
      value: trueReward,
      releaseStep: this.timeStep + this.delay
    });

    let delayedReward = 0;
    const readyIdx = this.rewardQueue.findIndex(r => r.releaseStep <= this.timeStep);
    if (readyIdx !== -1) {
      delayedReward = this.rewardQueue[readyIdx].value;
      this.rewardQueue.splice(readyIdx, 1);
    }

    this.timeStep++;

    return {
      obs: {
        hiddenDemand: demand,
        observedBacklog: Math.round(this.backlog), // discretize for tabular learning
        timeStep: this.timeStep
      },
      delayedReward,
      trueReward
    };
  }

  public reset(): EnvState {
    this.backlog = 0;
    this.timeStep = 0;
    this.rewardQueue = [];
    return {
      hiddenDemand: 5,
      observedBacklog: 0,
      timeStep: 0
    };
  }
}
