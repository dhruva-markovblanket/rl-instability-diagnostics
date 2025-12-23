
export enum CreditStrategy {
  IMMEDIATE = 'IMMEDIATE',
  DELAYED = 'DELAYED',
  REDISTRIBUTED = 'REDISTRIBUTED',
  ELIGIBILITY_TRACE = 'ELIGIBILITY_TRACE'
}

export interface EnvState {
  hiddenDemand: number;
  observedBacklog: number;
  timeStep: number;
}

export interface StepRecord {
  step: number;
  state: EnvState;
  action: number;
  rewardSignal: number;
  actualReward: number;
  qValueMax: number;
  policyOscillation: number;
}

export interface ExperimentParams {
  rewardDelay: number;
  learningRate: number;
  discountFactor: number;
  noiseLevel: number;
  capacityLimit: number;
  strategy: CreditStrategy;
  // Optional RNG seed for reproducible experiments. If omitted, runs are non-deterministic.
  seed?: number | null;
}

export interface ExperimentResult {
  records: StepRecord[];
  convergenceTime: number | null;
  varianceValue: number;
}
