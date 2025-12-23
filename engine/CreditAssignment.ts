
/**
 * RewardFilter: utility functions to produce weightings used when redistributing
 * a scalar reward back across a window of past steps (credit assignment).
 *
 * NOTE (indexing): Returned arrays are ordered such that index 0 corresponds
 * to the most recent past step (offset 0). For example, with windowSize=3,
 * weights[0] is the weight applied to R_{t}, weights[1] to R_{t-1}, and so on.
 */
export class RewardFilter {
  /**
   * Exponential decay redistribution
   * Returns an array of weights summing to 1.0. Index 0 is most recent.
   */
  public static getExponentialWeights(windowSize: number, decay: number = 0.5): number[] {
    const weights: number[] = [];
    let sum = 0;
    for (let i = 0; i < windowSize; i++) {
      const w = Math.pow(decay, i);
      weights.push(w);
      sum += w;
    }
    return weights.map(w => w / sum); // Normalize
  }

  /**
   * Uniform window redistribution (equal weights). Index 0 is most recent.
   */
  public static getUniformWeights(windowSize: number): number[] {
    return new Array(windowSize).fill(1.0 / windowSize);
  }
}
