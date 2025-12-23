import React, { useState, useEffect, useCallback, useRef } from 'react';
import { 
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, AreaChart, Area 
} from 'recharts';
import { 
  Activity, Settings, Play, Square, RefreshCcw, BookOpen, AlertCircle, Info 
} from 'lucide-react';
import { ResourceAllocationEnv } from './engine/ResourceAllocationEnv';
import { TabularQAgent } from './engine/TabularQAgent';
import { seed as rngSeed } from './engine/Random';
import { CreditStrategy, ExperimentParams, StepRecord } from './types';

const INITIAL_PARAMS: ExperimentParams = {
  rewardDelay: 5,
  learningRate: 0.1,
  discountFactor: 0.9,
  noiseLevel: 1.0,
  capacityLimit: 10,
  strategy: CreditStrategy.DELAYED,
  seed: null
};

export default function App() {
  const [params, setParams] = useState<ExperimentParams>(INITIAL_PARAMS);
  const [isRunning, setIsRunning] = useState(false);
  const [history, setHistory] = useState<StepRecord[]>([]);
  const [view, setView] = useState<'dashboard' | 'theory'>('dashboard');
  
  const envRef = useRef<ResourceAllocationEnv | null>(null);
  const agentRef = useRef<TabularQAgent | null>(null);
  const timerRef = useRef<number | null>(null);

  const resetExperiment = useCallback(() => {
    setIsRunning(false);
    if (timerRef.current) window.clearInterval(timerRef.current);
    // Seed RNG if provided for reproducible experiments
    if (params.seed != null) {
      rngSeed(params.seed);
    }

    envRef.current = new ResourceAllocationEnv(params.rewardDelay, params.noiseLevel);
    agentRef.current = new TabularQAgent(
      params.capacityLimit + 1,
      params.learningRate,
      params.discountFactor
    );
    setHistory([]);
  }, [params]);

  useEffect(() => {
    resetExperiment();
    return () => { if (timerRef.current) window.clearInterval(timerRef.current); };
  }, [resetExperiment]);

  const runStep = useCallback(() => {
    if (!envRef.current || !agentRef.current) return;

    const currentHistory = history;
    const lastStep = currentHistory[currentHistory.length - 1];
    const currentObs = lastStep ? lastStep.state.observedBacklog : 0;
    
    // Agent chooses action based on current observation
    const action = agentRef.current.getAction(currentObs);
    
    // Env progresses
    const { obs: nextObs, delayedReward, trueReward } = envRef.current.step(action);

    // Agent Update
    // In 'DELAYED' mode, we update the Q-table using the signal currently emitted by the env
    // In 'IMMEDIATE' mode, we use the true hidden reward (Oracle/Benchmark)
    const rewardToApply = params.strategy === CreditStrategy.IMMEDIATE ? trueReward : delayedReward;
    
    // Logic: If delay > 0 and using DELAYED strategy, we are applying R_{t-k} to (S_t, A_t).
    // This is the source of the non-Markovian instability.
    agentRef.current.update(currentObs, action, rewardToApply, nextObs.observedBacklog);

    const record: StepRecord = {
      step: nextObs.timeStep,
      state: nextObs,
      action,
      rewardSignal: rewardToApply,
      actualReward: trueReward,
      qValueMax: agentRef.current.getMaxQ(),
      policyOscillation: agentRef.current.getRecentOscillation()
    };

    setHistory(prev => {
      const next = [...prev, record];
      return next.slice(-200); // Keep window for performance
    });
  }, [history, params.strategy]);

  useEffect(() => {
    if (isRunning) {
      timerRef.current = window.setInterval(runStep, 50);
    } else {
      if (timerRef.current) window.clearInterval(timerRef.current);
    }
    return () => { if (timerRef.current) window.clearInterval(timerRef.current); };
  }, [isRunning, runStep]);

  return (
    <div className="flex flex-col h-screen bg-slate-950 font-sans">
      {/* Header */}
      <header className="border-b border-slate-800 bg-slate-900/50 p-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Activity className="text-emerald-500" />
          <h1 className="text-xl font-bold tracking-tight text-slate-100">
            RL Instability — Research Prototype
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <button 
            onClick={() => setView('dashboard')}
            className={`px-4 py-2 rounded-md transition ${view === 'dashboard' ? 'bg-slate-700' : 'hover:bg-slate-800'}`}
          >
            Experiment
          </button>
          <button 
             onClick={() => setView('theory')}
             className={`px-4 py-2 rounded-md transition ${view === 'theory' ? 'bg-slate-700' : 'hover:bg-slate-800'}`}
          >
            Theory & Methods
          </button>
        </div>
      </header>

      <main className="flex flex-1 overflow-hidden">
        {view === 'dashboard' ? (
          <>
            {/* Control Sidebar */}
            <aside className="w-80 border-r border-slate-800 bg-slate-900/30 p-6 overflow-y-auto">
              <div className="flex items-center gap-2 mb-6 text-slate-400">
                <Settings size={18} />
                <h2 className="font-semibold uppercase text-xs tracking-widest">Configuration</h2>
              </div>

              <div className="space-y-6">
                <div>
                  <label className="block text-sm font-medium text-slate-400 mb-2">Random Seed (optional)</label>
                  <input
                    type="number"
                    step="1"
                    value={params.seed ?? ''}
                    onChange={e => setParams({...params, seed: e.target.value === '' ? null : parseInt(e.target.value)})}
                    className="w-full bg-slate-800 border border-slate-700 rounded-md p-2 text-sm font-mono"
                    placeholder="leave blank for non-deterministic"
                  />
                  <p className="text-[10px] text-slate-500 mt-2 italic">Set a seed to reproduce runs; leave blank for stochastic runs.</p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-400 mb-2">Reward Delay (k steps)</label>
                  <input 
                    type="range" min="0" max="20" 
                    value={params.rewardDelay}
                    onChange={e => setParams({...params, rewardDelay: parseInt(e.target.value)})}
                    className="w-full accent-emerald-500"
                  />
                  <div className="flex justify-between text-xs text-slate-500 mt-1">
                    <span>Markovian (0)</span>
                    <span className="text-emerald-400 font-mono">{params.rewardDelay}</span>
                    <span>Severe (20)</span>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-400 mb-2">Credit Assignment Strategy</label>
                  <select 
                    value={params.strategy}
                    onChange={e => setParams({...params, strategy: e.target.value as CreditStrategy})}
                    className="w-full bg-slate-800 border border-slate-700 rounded-md p-2 text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
                  >
                    <option value={CreditStrategy.DELAYED}>Standard (Delayed)</option>
                    <option value={CreditStrategy.IMMEDIATE}>Oracle (Immediate)</option>
                  </select>
                  <p className="text-[10px] text-slate-500 mt-2 italic leading-relaxed">
                    Standard strategy applies R[t] to S[t], even if R[t] actually belongs to S[t-k].
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-400 mb-1">Learning Rate (α)</label>
                    <input 
                      type="number" step="0.05" min="0" max="1"
                      value={params.learningRate}
                      onChange={e => setParams({...params, learningRate: parseFloat(e.target.value)})}
                      className="w-full bg-slate-800 border border-slate-700 rounded-md p-1.5 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-400 mb-1">Discount (γ)</label>
                    <input 
                      type="number" step="0.05" min="0" max="1"
                      value={params.discountFactor}
                      onChange={e => setParams({...params, discountFactor: parseFloat(e.target.value)})}
                      className="w-full bg-slate-800 border border-slate-700 rounded-md p-1.5 text-sm font-mono"
                    />
                  </div>
                </div>

                <div className="pt-6 border-t border-slate-800 flex flex-col gap-3">
                  <button 
                    onClick={() => setIsRunning(!isRunning)}
                    className={`w-full flex items-center justify-center gap-2 py-3 rounded-lg font-bold transition ${
                      isRunning ? 'bg-amber-500 text-amber-950 hover:bg-amber-400' : 'bg-emerald-600 text-emerald-50 hover:bg-emerald-500'
                    }`}
                  >
                    {isRunning ? <Square size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}
                    {isRunning ? 'Stop' : 'Run Experiment'}
                  </button>
                  <button 
                    onClick={resetExperiment}
                    className="w-full flex items-center justify-center gap-2 py-3 bg-slate-800 text-slate-300 rounded-lg hover:bg-slate-700 transition"
                  >
                    <RefreshCcw size={18} />
                    Reset Experiment
                  </button>
                </div>
              </div>

              <div className="mt-12 p-4 rounded-lg bg-slate-900 border border-amber-900/30">
                 <div className="flex items-start gap-3">
                   <AlertCircle className="text-amber-500 shrink-0" size={16} />
                   <div>
                     <h4 className="text-xs font-bold text-amber-500 uppercase tracking-tighter">Hypothesis</h4>
                     <p className="text-[11px] text-slate-400 mt-1 leading-normal">
                       When Delay (k) &gt; 0, the environment is non-Markovian relative to the agent's observation. Expect chattering and value divergence.
                     </p>
                   </div>
                 </div>
              </div>
            </aside>

            {/* Visualization Area */}
            <section className="flex-1 p-6 overflow-y-auto bg-slate-950">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 h-full auto-rows-fr">
                
                {/* Chart 1: Dynamics */}
                <div className="bg-slate-900/40 border border-slate-800 p-4 rounded-xl flex flex-col">
                   <div className="flex items-center justify-between mb-4">
                     <h3 className="text-sm font-medium text-slate-300 flex items-center gap-2">
                       <Activity size={14} className="text-emerald-400" />
                       State Dynamics (Backlog vs Hidden Demand)
                     </h3>
                   </div>
                   <div className="flex-1 min-h-[250px]">
                     <ResponsiveContainer width="100%" height="100%">
                       <LineChart data={history}>
                         <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                         <XAxis dataKey="step" hide />
                         <YAxis stroke="#64748b" fontSize={10} />
                         <Tooltip contentStyle={{backgroundColor: '#0f172a', border: '1px solid #334155'}} />
                         <Legend iconType="circle" />
                         <Line type="monotone" dataKey="state.observedBacklog" name="Observed Backlog" stroke="#10b981" strokeWidth={2} dot={false} isAnimationActive={false} />
                         <Line type="monotone" dataKey="state.hiddenDemand" name="Hidden Demand" stroke="#6366f1" strokeWidth={1} strokeDasharray="5 5" dot={false} isAnimationActive={false} />
                       </LineChart>
                     </ResponsiveContainer>
                   </div>
                </div>

                {/* Chart 2: Policy Stability */}
                <div className="bg-slate-900/40 border border-slate-800 p-4 rounded-xl flex flex-col">
                   <div className="flex items-center justify-between mb-4">
                     <h3 className="text-sm font-medium text-slate-300 flex items-center gap-2">
                       <Info size={14} className="text-amber-400" />
                       Policy Oscillation (Diagnostic)
                     </h3>
                   </div>
                   <div className="flex-1 min-h-[250px]">
                     <ResponsiveContainer width="100%" height="100%">
                       <AreaChart data={history}>
                         <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                         <XAxis dataKey="step" hide />
                         <YAxis stroke="#64748b" fontSize={10} />
                         <Tooltip contentStyle={{backgroundColor: '#0f172a', border: '1px solid #334155'}} />
                         <Area type="monotone" dataKey="policyOscillation" name="Policy StdDev" stroke="#f59e0b" fill="#f59e0b22" isAnimationActive={false} />
                       </AreaChart>
                     </ResponsiveContainer>
                   </div>
                </div>

                {/* Chart 3: Value Surface */}
                <div className="bg-slate-900/40 border border-slate-800 p-4 rounded-xl flex flex-col">
                   <div className="flex items-center justify-between mb-4">
                     <h3 className="text-sm font-medium text-slate-300 flex items-center gap-2">
                       <Activity size={14} className="text-pink-400" />
                       Maximum Q-Value (Divergence Monitor)
                     </h3>
                   </div>
                   <div className="flex-1 min-h-[250px]">
                     <ResponsiveContainer width="100%" height="100%">
                       <LineChart data={history}>
                         <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                         <XAxis dataKey="step" hide />
                         <YAxis stroke="#64748b" fontSize={10} />
                         <Tooltip contentStyle={{backgroundColor: '#0f172a', border: '1px solid #334155'}} />
                         <Line type="monotone" dataKey="qValueMax" name="Max |Q|" stroke="#ec4899" strokeWidth={2} dot={false} isAnimationActive={false} />
                       </LineChart>
                     </ResponsiveContainer>
                   </div>
                </div>

                {/* Data Inspector */}
                <div className="bg-slate-900/40 border border-slate-800 p-4 rounded-xl flex flex-col">
                   <h3 className="text-sm font-medium text-slate-300 mb-4 uppercase tracking-tighter">Live Telemetry</h3>
                   <div className="grid grid-cols-2 gap-4 text-xs font-mono">
                      <div className="p-3 bg-slate-950 rounded border border-slate-800">
                        <span className="text-slate-500">Current Step:</span>
                        <div className="text-xl text-slate-200">{history[history.length-1]?.step || 0}</div>
                      </div>
                      <div className="p-3 bg-slate-950 rounded border border-slate-800">
                        <span className="text-slate-500">Last Action:</span>
                        <div className="text-xl text-emerald-400">{history[history.length-1]?.action || 0}</div>
                      </div>
                      <div className="p-3 bg-slate-950 rounded border border-slate-800">
                        <span className="text-slate-500">Signal (R):</span>
                        <div className={`text-xl ${history[history.length-1]?.rewardSignal < 0 ? 'text-red-400' : 'text-slate-200'}`}>
                          {history[history.length-1]?.rewardSignal.toFixed(2) || "0.00"}
                        </div>
                      </div>
                      <div className="p-3 bg-slate-950 rounded border border-slate-800">
                        <span className="text-slate-500">Ground Truth:</span>
                        <div className="text-xl text-slate-200">{history[history.length-1]?.actualReward.toFixed(2) || "0.00"}</div>
                      </div>
                   </div>
                   <div className="mt-auto pt-4 text-[10px] text-slate-500">
                     Simulating a {params.rewardDelay}-step delay in feedback. Observe if 'Max |Q|' stabilizes or grows indefinitely.
                   </div>
                </div>

              </div>
            </section>
          </>
        ) : (
          <div className="flex-1 overflow-y-auto p-12 max-w-4xl mx-auto bg-slate-950 text-slate-300 leading-relaxed">
            <h2 className="text-3xl font-bold text-slate-100 mb-6 flex items-center gap-3">
              <BookOpen className="text-emerald-500" /> Research Abstract
            </h2>
            <div className="space-y-8">
              <section>
                <h3 className="text-xl font-semibold text-emerald-400 mb-2">Problem Statement</h3>
                <p>
                  Reinforcement Learning (RL) assumes the Markov Property: the current state contains all necessary information for optimal decision making. 
                  However, in many real-world systems (robotics, finance, telecommunications), rewards are <strong>delayed</strong> by an unknown factor <em>k</em>. 
                  {/* Replaced LaTeX notation with sub tags to fix variable parsing errors (Cannot find name 't', 'k') */}
                  This creates a violation where R<sub>t</sub> is associated with (S<sub>t</sub>, A<sub>t</sub>) when it was actually produced by (S<sub>t-k</sub>, A<sub>t-k</sub>).
                </p>
              </section>

              <section>
                <h3 className="text-xl font-semibold text-emerald-400 mb-2">System Design</h3>
                <p>
                  This simulator utilizes a <strong>Resource Allocation Queue</strong> as the environment. 
                  The hidden state (Demand) follows a non-stationary periodic cycle. The agent observes the current Backlog. 
                  Instability occurs when the agent overreacts to old signals, creating a <em>"bullwhip effect"</em> in policy updates.
                </p>
              </section>

              <section>
                <h3 className="text-xl font-semibold text-emerald-400 mb-2">Key Diagnostics</h3>
                <ul className="list-disc pl-5 space-y-2">
                  <li><strong>Policy Oscillation:</strong> Measured as the standard deviation of chosen actions in a sliding window. High oscillation indicates "chattering."</li>
                  <li><strong>Value Divergence:</strong> Tracking the maximum absolute Q-value. In non-Markovian settings with delays, value estimates often fail to converge and instead oscillate or diverge.</li>
                  <li><strong>Credit Alignment:</strong> Comparison between the immediate reward signal received by the agent versus the ground truth performance of the environment.</li>
                </ul>
              </section>

              <section>
                <h3 className="text-xl font-semibold text-emerald-400 mb-2">Expected Observations</h3>
                <p>
                  When Delay is set to <strong>0</strong>, the agent quickly finds a stable capacity level that tracks demand. 
                  As Delay <strong>increases</strong>, you will observe the policy standard deviation spike. The agent begins oscillating between minimum and maximum capacity, 
                  unable to assign the delayed penalties to the correct actions.
                </p>
              </section>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
