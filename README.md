# RL-Instability

A research-oriented diagnostic simulator for studying instability, oscillation,
and divergence in reinforcement learning under delayed rewards and partial observability.

This repository is **not** an LLM application and does **not** depend on Gemini or
any large language model. It is a systems-level analysis tool.

---

## Project Goal

To empirically study how assumptions commonly made in reinforcement learning
(e.g., Markovian state, immediate rewards) break down when:

- rewards are delayed
- the environment is partially observable
- credit assignment is altered

The focus is on **learning dynamics and stability**, not benchmark performance.

## Design Assumptions & Limitations

- **Observation model (explicit):** The agent observes only the backlog (`observedBacklog`). It does NOT observe hidden demand, the time index, or other latent variables. This is an intentional partial-observability setup to study Markov vs non-Markov effects.
- **Finite tabular state:** Backlog is discretized and clamped to a finite range (0..MAX_BACKLOG) to keep a tabular Q representation tractable. Values above `MAX_BACKLOG` collapse into a top bin (state aliasing).
- **Delayed reward semantics:** The environment emits a true reward `R_t` at time t and the simulator can present a delayed or redistributed signal to the agent. In the baseline experiments the (possibly delayed) `R_t` may be applied to `S_t` (not `S_{t-k}`) — this deliberate mismatch probes credit-assignment instability.
- **Reproducibility:** Randomness is exposed via a seedable RNG utility; you can set a seed to reproduce runs. By default experiments are non-deterministic unless a seed is provided.


---

## Example: Using RewardFilter to redistribute delayed reward

The `RewardFilter` utilities provide weightings to redistribute a scalar reward across a short history window. Index 0 corresponds to the most recent past step.

Example (pseudo-code):

```ts
import { RewardFilter } from './engine/CreditAssignment';

// Suppose a delayed scalar reward r_t arrives and we want to redistribute
// it across the last 3 time-steps using exponential decay.
const weights = RewardFilter.getExponentialWeights(3, 0.6); // [w0, w1, w2]
const pastSteps = [ (s,a)_{t}, (s,a)_{t-1}, (s,a)_{t-2} ];
for (let i = 0; i < 3; i++) {
  const apportioned = weights[i] * r_t;
  // apply apportioned to Q-update of pastSteps[i]
}
```

This makes credit assignment semantics explicit: `weights[0]` applies to the most recent past action.

## Current Status (v0.4 – Baseline)

Implemented:
- Minimal backlog / hidden-demand environment
- Explicit reward delay parameter (k)
- Simple RL agent (tabular / linear)
- Diagnostic visualizations for:
  - state mismatch (hidden vs observed)
  - policy oscillation / chattering
  - Q-value divergence
- Verified Markov sanity case (k = 0):
  - bounded Q-values
  - no reward distortion
  - stable (possibly limit-cycle) control

Not yet implemented:
- Memory-augmented agents
- Formal stability bounds
- Multi-environment evaluation
- Theoretical guarantees

---

## Running Local
