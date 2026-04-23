import React, { useState, useEffect, useRef } from "react";
import { Bar } from "react-chartjs-2";
import { motion, AnimatePresence } from "framer-motion";
import { 
  Play, 
  Sparkles, 
  Zap, 
  Activity, 
  Info,
  Layers,
  BarChart,
  Settings2,
  StopCircle,
  Sun,
  Moon
} from "lucide-react";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,
} from "chart.js";

// Register ChartJS Components
ChartJS.register(CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend);

// Global Chart configuration for dark theme
ChartJS.defaults.color = "#94a3b8";
ChartJS.defaults.scale.grid.color = "rgba(148, 163, 184, 0.05)";
ChartJS.defaults.font.family = "'Inter', sans-serif";

const commonChartOptions = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    legend: { display: false },
    tooltip: {
      backgroundColor: "rgba(15, 23, 42, 0.9)",
      titleColor: "#f8fafc",
      bodyColor: "#cbd5e1",
      borderColor: "rgba(255,255,255,0.1)",
      borderWidth: 1,
      padding: 12,
      cornerRadius: 12,
      displayColors: false,
      callbacks: {
        label: (context) => `${context.parsed.y.toFixed(2)} ms`
      }
    },
  },
  scales: {
    x: {
      grid: { display: false },
      ticks: { font: { weight: 500 } }
    },
    y: {
      beginAtZero: true,
      border: { display: false },
      ticks: {
        maxTicksLimit: 6,
        callback: (value) => value + "ms"
      }
    }
  },
  animation: {
    duration: 1500,
    easing: 'easeOutQuart'
  }
};

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

function SortingVisualizer() {
  const [isDarkMode, setIsDarkMode] = useState(true);
  const [input, setInput] = useState("");
  const [error, setError] = useState(null);
  
  // Visualizer State
  const [visualArray, setVisualArray] = useState([]);
  const [isSorting, setIsSorting] = useState(false);
  const [speed, setSpeed] = useState(300); // Ms per step
  const abortControllerRef = useRef(null);

  // Performance State
  const [result, setResult] = useState([]); // for performance result
  const [times, setTimes] = useState({
    bubble: null,
    quick: null,
    merge: null,
  });

  // ------------------------------------------------------------------------
  // UTILS
  // ------------------------------------------------------------------------

  const parseInput = () => {
    let arr = [];
    if (input.includes(",")) {
      arr = input
        .split(",")
        .map(num => Number(num.trim()))
        .filter(num => !isNaN(num) && num !== "");
    } else {
      arr = input.split("").map(n => {
        const num = Number(n);
        return n.trim() === "" ? NaN : num;
      }).filter(num => !isNaN(num));
    }
    return arr;
  };

  const initVisualArray = () => {
    if (isSorting) return null;
    setError(null);
    if (!input.trim()) {
      setError("Please enter some numbers.");
      return null;
    }
    
    let arr = parseInput();
    
    if (arr.length === 0) {
      setError("Invalid input. Use numbers separated by commas.");
      return null;
    }

    const newArr = arr.map((val, idx) => ({
      id: `id-${idx}-${val}-${Math.random()}`,
      val,
      state: 'idle'
    }));
    
    setVisualArray(newArr);
    return newArr;
  };

  const stopAnimation = () => {
    if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        setIsSorting(false);
        // Turn everything back to idle but keep current order so they don't jump around badly.
        setVisualArray(prev => prev.map(item => ({ ...item, state: 'idle' })));
    }
  };

  // ------------------------------------------------------------------------
  // ALGORITHM: VISUAL GENERATORS
  // ------------------------------------------------------------------------

  function* bubbleSortGenerator(arr) {
    let a = [...arr];
    for (let i = 0; i < a.length; i++) {
        let swapped = false;
        for (let j = 0; j < a.length - i - 1; j++) {
            yield { type: 'compare', indices: [j, j + 1] };
            if (a[j].val > a[j + 1].val) {
                yield { type: 'swap', indices: [j, j + 1] };
                let temp = a[j];
                a[j] = a[j + 1];
                a[j + 1] = temp;
                swapped = true;
            }
        }
        yield { type: 'sorted', index: a.length - i - 1 };
        // Optimization: if no swaps in inner loop, rest is sorted.
        if (!swapped) {
            for(let x = 0; x < a.length - i; x++) {
                yield { type: 'sorted', index: x };
            }
            break;
        }
    }
    if (a.length > 0) yield { type: 'sorted', index: 0 };
  }

  function* quickSortGenerator(arr) {
    let a = [...arr];
    
    function* qs(low, high) {
      if (low < high) {
        let pi = yield* partition(low, high);
        yield { type: 'sorted', index: pi };
        yield* qs(low, pi - 1);
        yield* qs(pi + 1, high);
      } else if (low === high) {
          yield { type: 'sorted', index: low };
      }
    }

    function* partition(low, high) {
      let pivot = a[high].val;
      yield { type: 'compare', indices: [high] }; // Highlight pivot
      let i = low - 1;

      for (let j = low; j < high; j++) {
        yield { type: 'compare', indices: [j, high] };
        if (a[j].val < pivot) {
          i++;
          if (i !== j) {
            yield { type: 'swap', indices: [i, j] };
            let temp = a[i];
            a[i] = a[j];
            a[j] = temp;
          }
        }
      }
      if (i + 1 !== high) {
        yield { type: 'swap', indices: [i + 1, high] };
        let temp = a[i + 1];
        a[i + 1] = a[high];
        a[high] = temp;
      }
      
      return i + 1;
    }

    yield* qs(0, a.length - 1);
  }

  function* mergeSortGenerator(arr) {
    let a = [...arr];

    function* ms(l, r) {
      if (l < r) {
        let m = Math.floor(l + (r - l) / 2);
        yield* ms(l, m);
        yield* ms(m + 1, r);
        yield* merge(l, m, r);
      }
    }

    function* merge(l, m, r) {
      let n1 = m - l + 1;
      let n2 = r - m;
      let L = new Array(n1);
      let R = new Array(n2);

      for (let i = 0; i < n1; i++) L[i] = a[l + i];
      for (let j = 0; j < n2; j++) R[j] = a[m + 1 + j];

      let i = 0, j = 0, k = l;

      while (i < n1 && j < n2) {
        yield { type: 'compare', indices: [k, Math.min(r, m+1+j)] }; // approximate highlight
        
        if (L[i].val <= R[j].val) {
          a[k] = L[i];
          yield { type: 'overwrite', index: k, item: L[i] };
          i++;
        } else {
          a[k] = R[j];
          yield { type: 'overwrite', index: k, item: R[j] };
          j++;
        }
        k++;
      }

      while (i < n1) {
        a[k] = L[i];
        yield { type: 'overwrite', index: k, item: L[i] };
        i++;
        k++;
      }

      while (j < n2) {
        a[k] = R[j];
        yield { type: 'overwrite', index: k, item: R[j] };
        j++;
        k++;
      }
      
      // mark current section as sorted if it's the final pass
      if (l === 0 && r === arr.length - 1) {
          for(let x=0; x<=r; x++) {
              yield { type: 'sorted', index: x };
          }
      }
    }

    yield* ms(0, a.length - 1);
  }

  // ------------------------------------------------------------------------
  // ALGORITHM: PURE PERFORMANCE (For Compare All)
  // ------------------------------------------------------------------------

  const bubbleSortPure = (arr) => {
    let a = [...arr];
    let start = performance.now();
    for (let i = 0; i < a.length; i++) {
      for (let j = 0; j < a.length - i - 1; j++) {
        if (a[j] > a[j + 1]) {
          [a[j], a[j + 1]] = [a[j + 1], a[j]];
        }
      }
    }
    let end = performance.now();
    return { result: a, time: end - start };
  };

  const quickSortPure = (arr) => {
    if (arr.length <= 1) return arr;
    const pivot = arr[arr.length - 1];
    const left = [];
    const right = [];
    for (let i = 0; i < arr.length - 1; i++) {
      if (arr[i] < pivot) left.push(arr[i]);
      else right.push(arr[i]);
    }
    return [...quickSortPure(left), pivot, ...quickSortPure(right)];
  };

  const mergeSortPure = (arr) => {
    if (arr.length <= 1) return arr;
    let mid = Math.floor(arr.length / 2);
    const merge = (left, right) => {
      let result = [], i = 0, j = 0;
      while (i < left.length && j < right.length) {
        result.push(left[i] < right[j] ? left[i++] : right[j++]);
      }
      return result.concat(left.slice(i)).concat(right.slice(j));
    };
    return merge(mergeSortPure(arr.slice(0, mid)), mergeSortPure(arr.slice(mid)));
  };

  const compareAll = () => {
    if (isSorting) return;
    let arr = parseInput();
    if (!arr || !arr.length) return;

    let bubbleRes = bubbleSortPure(arr);
    
    let startQ = performance.now();
    quickSortPure(arr);
    let quickTime = performance.now() - startQ;

    let startM = performance.now();
    mergeSortPure(arr);
    let mergeTime = performance.now() - startM;

    setTimes({
      bubble: bubbleRes.time,
      quick: quickTime,
      merge: mergeTime,
    });
    setResult(bubbleRes.result); 
  };


  // ------------------------------------------------------------------------
  // ANIMATION PLAYER ENGINE
  // ------------------------------------------------------------------------

  const playAnimation = async (generator) => {
    setIsSorting(true);
    abortControllerRef.current = new AbortController();
    const { signal } = abortControllerRef.current;

    for (let step of generator) {
      if (signal.aborted) break;

      setVisualArray(prev => {
        let next = [...prev];
        
        // Reset non-sorted to idle before applying new states
        next = next.map(item => item.state === 'sorted' ? item : { ...item, state: 'idle' });

        if (step.type === 'compare') {
            step.indices.forEach(i => {
                if(next[i] && next[i].state !== 'sorted') next[i].state = 'comparing';
            });
        } else if (step.type === 'swap') {
            let [i, j] = step.indices;
            if(next[i]) next[i].state = 'swapping';
            if(next[j]) next[j].state = 'swapping';
            // Swap positions
            let temp = next[i];
            next[i] = next[j];
            next[j] = temp;
        } else if (step.type === 'overwrite') {
            let k = step.index;
            let newItem = step.item;
            next[k] = { id: `id-${k}-${newItem.val}-${Math.random()}`, val: newItem.val, state: 'swapping' };
        } else if (step.type === 'sorted') {
            if (step.index !== undefined && next[step.index]) {
                next[step.index].state = 'sorted';
            }
        }
        return next;
      });

      await sleep(speed);
      if (signal.aborted) break;
    }

    if (!signal.aborted) {
        // Final sweep to ensure everything is sorted state
        setVisualArray(prev => prev.map(item => ({ ...item, state: 'sorted' })));
    }
    
    setIsSorting(false);
  };

  const handleVisualSort = (type) => {
    let arr = initVisualArray();
    if (!arr) return;

    if (abortControllerRef.current) {
        abortControllerRef.current.abort();
    }

    let generator;
    if (type === "bubble") generator = bubbleSortGenerator(arr);
    if (type === "quick") generator = quickSortGenerator(arr);
    if (type === "merge") generator = mergeSortGenerator(arr);
    
    if(generator) playAnimation(generator);
  };

  return (
    <div className={`min-h-screen py-12 px-4 sm:px-6 lg:px-8 flex flex-col gap-8 relative z-10 selection:bg-purple-500/30 font-sans transition-colors duration-500 ${isDarkMode ? 'dark bg-[#050505]' : 'bg-slate-50'}`}>
      
      {/* Theme Toggle Button */}
      <div className="absolute top-6 right-6 z-50">
        <button 
          onClick={() => setIsDarkMode(!isDarkMode)}
          className="p-3 rounded-full glass-panel flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-purple-500 dark:hover:text-purple-400 transition-all hover:scale-110"
        >
          {isDarkMode ? <Sun className="w-6 h-6" /> : <Moon className="w-6 h-6" />}
        </button>
      </div>

      <div className="max-w-7xl mx-auto w-full flex flex-col gap-8">
        {/* Cyberpunk Ambient Orbs */}
        <div className="fixed top-0 left-0 w-full h-full overflow-hidden -z-10 pointer-events-none">
          <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] rounded-full bg-purple-400/20 dark:bg-purple-600/10 blur-[120px] animate-pulse" style={{ animationDuration: '4s' }} />
          <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] rounded-full bg-cyan-400/20 dark:bg-cyan-600/10 blur-[120px] animate-pulse" style={{ animationDuration: '6s' }} />
          <div className="absolute top-[40%] left-[60%] w-[30%] h-[30%] rounded-full bg-fuchsia-400/20 dark:bg-fuchsia-600/10 blur-[100px] animate-pulse" style={{ animationDuration: '5s' }} />
        </div>

        {/* HEADER SECTION */}
        <motion.div 
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, ease: "easeOut" }}
          className="text-center"
        >
          <div className="inline-flex items-center justify-center p-4 mb-6 rounded-3xl bg-gradient-to-br from-purple-500/5 to-cyan-500/5 dark:from-purple-500/10 dark:to-cyan-500/10 border border-slate-200 dark:border-white/5 shadow-xl dark:shadow-[0_0_40px_rgba(139,92,246,0.15)] backdrop-blur-md relative overflow-hidden">
            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/50 dark:via-white/5 to-transparent -translate-x-[100%] animate-[shimmer_2s_infinite]" />
            <Activity className="w-12 h-12 text-purple-600 dark:text-purple-400 drop-shadow-md dark:drop-shadow-[0_0_10px_rgba(168,85,247,0.8)]" />
          </div>
          <h1 className="text-5xl md:text-7xl font-extrabold tracking-tight mb-6 mt-2 leading-tight">
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-purple-600 via-fuchsia-500 to-cyan-500 dark:from-purple-400 dark:via-fuchsia-400 dark:to-cyan-400 drop-shadow-sm">
              Smart Sorting
            </span>{" "}
            <span className="text-slate-900 dark:text-white drop-shadow-sm dark:drop-shadow-[0_2px_10px_rgba(255,255,255,0.2)]">Studio</span>
          </h1>
          <p className="text-xl text-slate-600 dark:text-slate-400 max-w-2xl mx-auto font-light tracking-wide">
          Experience algorithmic beauty in interactive 3D. 
          Visualize step-by-step logic or pit them in a high-speed race.
        </p>
      </motion.div>

      {/* INPUT & CONTROLS SECTION */}
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.6, delay: 0.2 }}
        className="glass-panel p-6 md:p-10 relative group hover:border-white/20 transition-all duration-500"
      >
        <div className="absolute inset-0 bg-gradient-to-br from-purple-500/5 to-cyan-500/5 opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
        <div className="absolute top-0 right-0 w-64 h-64 bg-purple-500/10 rounded-full blur-[80px] -mr-32 -mt-32 pointer-events-none transition-transform duration-700 group-hover:scale-150" />
        
        <div className="flex flex-col gap-8 relative z-10">
          <div className="flex flex-col md:flex-row gap-6 items-start md:items-end">
            <div className="w-full lg:w-2/3 relative">
              <label className="block text-sm font-semibold text-slate-300 mb-3 ml-1 tracking-wider uppercase flex items-center gap-2">
                <Layers className="w-4 h-4 text-cyan-400" /> Input Array
              </label>
              <div className="relative">
                <input
                  type="text"
                  placeholder="e.g. 5, 8, 3, 2, 9, 1, 4, 7"
                  value={input}
                  onChange={(e) => { setInput(e.target.value); setError(null); }}
                  disabled={isSorting}
                  className="glass-input text-xl disabled:opacity-50 disabled:cursor-not-allowed pl-6"
                />
                <div className="absolute inset-y-0 right-4 flex items-center">
                   <div className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse shadow-[0_0_10px_rgba(52,211,153,0.8)]" />
                </div>
              </div>
              <AnimatePresence>
                {error && (
                  <motion.p 
                    initial={{ opacity: 0, y: -10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className="absolute -bottom-8 left-2 text-red-400 text-sm flex items-center gap-1 font-medium bg-red-500/10 px-3 py-1 rounded-full border border-red-500/20"
                  >
                    <Info className="w-4 h-4" /> {error}
                  </motion.p>
                )}
              </AnimatePresence>
            </div>
            
            <div className="w-full lg:w-1/3">
                <label className="block text-sm font-semibold text-slate-300 mb-3 ml-1 uppercase tracking-wider flex items-center gap-2">
                    <Settings2 className="w-4 h-4 text-fuchsia-400" /> Speed Controller
                </label>
                <div className="flex items-center gap-4 bg-black/40 border border-white/10 rounded-xl px-5 py-4 shadow-inner backdrop-blur-md">
                    <span className="text-xs font-bold text-slate-400 uppercase tracking-widest">Fast</span>
                    <input 
                        type="range" 
                        min="50" 
                        max="1000" 
                        step="50"
                        value={speed} 
                        onChange={(e) => setSpeed(Number(e.target.value))}
                        disabled={isSorting}
                        className="w-full accent-fuchsia-500 cursor-pointer"
                        style={{ direction: 'rtl' }}
                    />
                    <span className="text-xs font-bold text-slate-400 uppercase tracking-widest">Slow</span>
                </div>
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-2">
            <button 
                onClick={() => handleVisualSort("bubble")} 
                disabled={isSorting}
                className="btn-secondary group flex-col py-4 items-center justify-center gap-3 disabled:opacity-50"
            >
              <div className="p-2 rounded-full bg-blue-500/10 border border-blue-500/20 group-hover:bg-blue-500/20 transition-colors shadow-[0_0_15px_rgba(59,130,246,0)] group-hover:shadow-[0_0_15px_rgba(59,130,246,0.3)]">
                <span className="block w-3 h-3 rounded-full bg-blue-400 group-hover:scale-125 transition-transform" />
              </div>
              <span className="font-semibold tracking-wide text-sm">Bubble Sort</span>
            </button>
            <button 
                onClick={() => handleVisualSort("quick")} 
                disabled={isSorting}
                className="btn-secondary group flex-col py-4 items-center justify-center gap-3 disabled:opacity-50"
            >
              <div className="p-2 rounded-full bg-emerald-500/10 border border-emerald-500/20 group-hover:bg-emerald-500/20 transition-colors shadow-[0_0_15px_rgba(16,185,129,0)] group-hover:shadow-[0_0_15px_rgba(16,185,129,0.3)]">
                <span className="block w-3 h-3 rounded-full bg-emerald-400 group-hover:scale-125 transition-transform" />
              </div>
              <span className="font-semibold tracking-wide text-sm">Quick Sort</span>
            </button>
            <button 
                onClick={() => handleVisualSort("merge")} 
                disabled={isSorting}
                className="btn-secondary group flex-col py-4 items-center justify-center gap-3 disabled:opacity-50"
            >
              <div className="p-2 rounded-full bg-fuchsia-500/10 border border-fuchsia-500/20 group-hover:bg-fuchsia-500/20 transition-colors shadow-[0_0_15px_rgba(217,70,239,0)] group-hover:shadow-[0_0_15px_rgba(217,70,239,0.3)]">
                <span className="block w-3 h-3 rounded-full bg-fuchsia-400 group-hover:scale-125 transition-transform" />
              </div>
              <span className="font-semibold tracking-wide text-sm">Merge Sort</span>
            </button>
            
            {isSorting ? (
                <button onClick={stopAnimation} className="btn-primary flex-col py-4 gap-3 bg-red-500/10 text-red-400 hover:bg-red-500/20 border border-red-500/20 shadow-[0_0_20px_rgba(239,68,68,0.2)]" style={{ background: 'none' }}>
                  <StopCircle className="w-6 h-6 animate-pulse" /> 
                  <span className="font-semibold tracking-wide text-sm">Stop Action</span>
                </button>
            ) : (
                <button onClick={compareAll} className="btn-primary flex-col py-4 gap-3">
                  <Zap className="w-6 h-6 text-yellow-300 drop-shadow-[0_0_8px_rgba(253,224,71,0.8)]" /> 
                  <span className="font-semibold tracking-wide text-sm">Compare All</span>
                </button>
            )}
          </div>
        </div>
      </motion.div>

      {/* 3D VISUALIZER DISPLAY */}
      <AnimatePresence>
        {visualArray.length > 0 && (
          <motion.div 
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="glass-panel p-6 md:p-10"
          >
            <div className="flex items-center gap-3 mb-8 text-slate-300 border-b border-white/5 pb-4">
              <Sparkles className="w-6 h-6 text-fuchsia-400 drop-shadow-[0_0_10px_rgba(217,70,239,0.8)]" />
              <h3 className="font-bold text-xl uppercase tracking-widest text-slate-200">3D Simulation Sequence</h3>
            </div>
            
            <div 
                className="w-full h-80 sm:h-96 bg-black/60 rounded-2xl border border-white/10 flex items-end justify-center gap-2 sm:gap-3 pb-12 px-4 overflow-hidden relative backdrop-blur-xl shadow-[inset_0_2px_20px_rgba(0,0,0,0.5)]"
                style={{ perspective: '1200px' }}
            >
                {/* 3D Floor horizon */}
                <div className="absolute bottom-0 w-[200%] h-32 bg-gradient-to-t from-purple-500/10 via-cyan-500/5 to-transparent rounded-[100%] blur-xl transform translate-y-16" />

                <AnimatePresence mode="popLayout">
                    {visualArray.map((item, i) => {
                        const isComparing = item.state === 'comparing';
                        const isSwapping = item.state === 'swapping';
                        const isSorted = item.state === 'sorted';
                        
                        const maxVal = Math.max(...visualArray.map(a => a.val));
                        const heightPerc = maxVal === 0 ? 10 : (item.val / maxVal) * 80;

                        // Gradient Styles instead of flat colors
                        let bgGradient = "bg-gradient-to-t from-slate-800 to-slate-600 border-slate-500";
                        let glowShadow = "shadow-[0_10px_30px_rgba(0,0,0,0.5)]";
                        let fontColor = "text-slate-300";

                        if (isComparing) {
                            bgGradient = "bg-gradient-to-t from-cyan-600 to-cyan-400 border-cyan-300";
                            glowShadow = "shadow-[0_0_40px_rgba(6,182,212,0.6)]";
                            fontColor = "text-white drop-shadow-[0_0_5px_rgba(255,255,255,0.8)]";
                        }
                        if (isSwapping) {
                            bgGradient = "bg-gradient-to-t from-fuchsia-600 to-purple-400 border-fuchsia-300";
                            glowShadow = "shadow-[0_0_50px_rgba(192,38,211,0.7)]";
                            fontColor = "text-white font-black drop-shadow-[0_0_8px_rgba(255,255,255,0.8)]";
                        }
                        if (isSorted) {
                            bgGradient = "bg-gradient-to-t from-emerald-600 to-emerald-400 border-emerald-300";
                            glowShadow = "shadow-[0_0_40px_rgba(16,185,129,0.5)]";
                            fontColor = "text-white drop-shadow-[0_0_5px_rgba(255,255,255,0.8)]";
                        }

                        return (
                            <motion.div
                                key={item.id}
                                layout
                                initial={{ opacity: 0, y: 100, scale: 0.8 }}
                                animate={{ 
                                    opacity: 1, 
                                    y: 0,
                                    scale: (isComparing || isSwapping) ? 1.05 : 1,
                                    z: (isComparing || isSwapping) ? 80 : 0,
                                    rotateX: (isSwapping) ? 15 : 0,
                                    rotateY: (isComparing) ? 10 : 0
                                }}
                                exit={{ opacity: 0, scale: 0, y: 50 }}
                                transition={{ 
                                    type: "spring", 
                                    stiffness: 300, 
                                    damping: 20,
                                    layout: { duration: speed / 1000 } 
                                }}
                                style={{ 
                                    height: `${Math.max(15, heightPerc)}%`,
                                    transformStyle: "preserve-3d"
                                }}
                                className={`w-8 sm:w-12 md:w-16 flex items-start justify-center rounded-t-lg border-t-[3px] border-l border-r ${bgGradient} ${glowShadow} ${fontColor} font-mono text-sm md:text-xl font-bold pt-4 transition-all duration-300 relative group`}
                            >
                                {/* Inner Specular Highlight */}
                                <div className="absolute inset-0 w-full h-full bg-gradient-to-r from-white/20 via-transparent to-black/20 rounded-t-lg pointer-events-none" />
                                <span className="relative z-10">{item.val}</span>
                            </motion.div>
                        )
                    })}
                </AnimatePresence>
            </div>
            
            {/* Status Guide */}
            <div className="flex flex-wrap items-center justify-center gap-6 md:gap-10 mt-8 text-sm text-slate-400 tracking-wider uppercase font-semibold">
                <div className="flex items-center gap-3">
                    <span className="w-4 h-4 rounded-full bg-gradient-to-t from-slate-600 to-slate-500 border border-slate-400 shadow-[0_0_10px_rgba(0,0,0,0.5)]"></span>
                    Unsorted
                </div>
                <div className="flex items-center gap-3">
                    <span className="w-4 h-4 rounded-full bg-gradient-to-t from-cyan-600 to-cyan-400 shadow-[0_0_15px_rgba(6,182,212,0.8)] border border-cyan-300"></span>
                    Comparing
                </div>
                <div className="flex items-center gap-3">
                    <span className="w-4 h-4 rounded-full bg-gradient-to-t from-fuchsia-600 to-purple-400 shadow-[0_0_15px_rgba(192,38,211,0.8)] border border-fuchsia-300"></span>
                    Swapping
                </div>
                <div className="flex items-center gap-3">
                    <span className="w-4 h-4 rounded-full bg-gradient-to-t from-emerald-600 to-emerald-400 shadow-[0_0_15px_rgba(16,185,129,0.8)] border border-emerald-300"></span>
                    Sorted
                </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>


      {/* PERFORMANCE CHARTS CONTAINER */}
      {(times.bubble !== null || times.quick !== null || times.merge !== null) && (
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-4"
        >
          {/* Bubble Chart */}
          <div className="glass-panel p-5 relative overflow-hidden transition-all duration-300 hover:border-blue-500/30">
            <div className="absolute top-0 right-0 w-32 h-32 bg-blue-500/10 rounded-full blur-[40px] -mr-16 -mt-16 pointer-events-none" />
            <div className="flex items-center justify-between mb-6">
              <h4 className="font-semibold text-slate-200 flex items-center gap-2">
                <span className="w-3 h-3 rounded-full bg-blue-400 shadow-[0_0_10px_rgba(96,165,250,0.5)]" />
                Bubble Sort
              </h4>
              {times.bubble !== null && (
                <span className="text-xl font-mono font-bold text-blue-400">
                  {times.bubble.toFixed(2)}<span className="text-sm text-slate-500 ml-1">ms</span>
                </span>
              )}
            </div>
            <div className="h-48 w-full relative z-10">
              {times.bubble !== null ? (
                <Bar 
                  data={{
                    labels: ["Bubble"],
                    datasets: [{
                      data: [times.bubble],
                      backgroundColor: "rgba(96, 165, 250, 0.8)",
                      hoverBackgroundColor: "rgba(96, 165, 250, 1)",
                      borderRadius: 6,
                      barPercentage: 0.5
                    }]
                  }} 
                  options={commonChartOptions} 
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center text-slate-600">
                  <BarChart className="w-8 h-8 mb-2 opacity-50" />
                  <span className="text-sm">No data</span>
                </div>
              )}
            </div>
          </div>

          {/* Quick Chart */}
          <div className="glass-panel p-5 relative overflow-hidden transition-all duration-300 hover:border-emerald-500/30">
            <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-500/10 rounded-full blur-[40px] -mr-16 -mt-16 pointer-events-none" />
            <div className="flex items-center justify-between mb-6">
              <h4 className="font-semibold text-slate-200 flex items-center gap-2">
                <span className="w-3 h-3 rounded-full bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.5)]" />
                Quick Sort
              </h4>
              {times.quick !== null && (
                <span className="text-xl font-mono font-bold text-emerald-400">
                  {times.quick.toFixed(2)}<span className="text-sm text-slate-500 ml-1">ms</span>
                </span>
              )}
            </div>
            <div className="h-48 w-full relative z-10">
              {times.quick !== null ? (
                <Bar 
                  data={{
                    labels: ["Quick"],
                    datasets: [{
                      data: [times.quick],
                      backgroundColor: "rgba(52, 211, 153, 0.8)",
                      hoverBackgroundColor: "rgba(52, 211, 153, 1)",
                      borderRadius: 6,
                      barPercentage: 0.5
                    }]
                  }} 
                  options={commonChartOptions} 
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center text-slate-600">
                  <BarChart className="w-8 h-8 mb-2 opacity-50" />
                  <span className="text-sm">No data</span>
                </div>
              )}
            </div>
          </div>

          {/* Merge Chart */}
          <div className="glass-panel p-5 relative overflow-hidden transition-all duration-300 hover:border-fuchsia-500/30">
            <div className="absolute top-0 right-0 w-32 h-32 bg-fuchsia-500/10 rounded-full blur-[40px] -mr-16 -mt-16 pointer-events-none" />
            <div className="flex items-center justify-between mb-6">
              <h4 className="font-semibold text-slate-200 flex items-center gap-2">
                <span className="w-3 h-3 rounded-full bg-fuchsia-400 shadow-[0_0_10px_rgba(232,121,249,0.5)]" />
                Merge Sort
              </h4>
              {times.merge !== null && (
                <span className="text-xl font-mono font-bold text-fuchsia-400">
                  {times.merge.toFixed(2)}<span className="text-sm text-slate-500 ml-1">ms</span>
                </span>
              )}
            </div>
            <div className="h-48 w-full relative z-10">
              {times.merge !== null ? (
                <Bar 
                  data={{
                    labels: ["Merge"],
                    datasets: [{
                      data: [times.merge],
                      backgroundColor: "rgba(232, 121, 249, 0.8)",
                      hoverBackgroundColor: "rgba(232, 121, 249, 1)",
                      borderRadius: 6,
                      barPercentage: 0.5
                    }]
                  }} 
                  options={commonChartOptions} 
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center text-slate-600">
                  <BarChart className="w-8 h-8 mb-2 opacity-50" />
                  <span className="text-sm">No data</span>
                </div>
              )}
            </div>
          </div>
        </motion.div>
      )}

      {/* TIME COMPLEXITY INFO */}
      <motion.div 
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.4 }}
        className="glass-panel p-6 md:p-10 mb-8"
      >
        <div className="flex items-center gap-3 mb-8 border-b border-white/5 pb-4">
          <div className="p-2.5 bg-gradient-to-br from-cyan-500/20 to-blue-500/20 rounded-xl border border-cyan-500/30 shadow-[0_0_15px_rgba(6,182,212,0.2)]">
            <Info className="w-5 h-5 text-cyan-400" />
          </div>
          <h3 className="text-xl font-bold text-slate-200 tracking-wide uppercase">Algorithm Complexity Matrix</h3>
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-black/40 rounded-2xl p-6 border border-white/5 hover:border-blue-500/50 hover:shadow-[0_0_30px_rgba(59,130,246,0.15)] transition-all duration-300 group">
            <div className="flex items-center gap-3 mb-5">
              <div className="bg-blue-500/20 p-2 rounded-lg group-hover:scale-110 transition-transform">
                 <span className="block w-2.5 h-2.5 rounded-full bg-blue-400 shadow-[0_0_10px_rgba(96,165,250,0.8)]" />
              </div>
              <h4 className="font-bold text-slate-200 tracking-wider">Bubble Sort</h4>
            </div>
            <div className="space-y-3 text-sm font-medium">
              <div className="flex justify-between border-b border-white/5 pb-2">
                <span className="text-slate-500">Best Case</span>
                <span className="font-mono text-emerald-400 bg-emerald-400/10 px-2 py-0.5 rounded">O(n)</span>
              </div>
              <div className="flex justify-between border-b border-white/5 pb-2">
                <span className="text-slate-500">Average</span>
                <span className="font-mono text-red-400 bg-red-400/10 px-2 py-0.5 rounded">O(n²)</span>
              </div>
              <div className="flex justify-between pt-1">
                <span className="text-slate-500">Worst Case</span>
                <span className="font-mono text-red-400 bg-red-400/10 px-2 py-0.5 rounded">O(n²)</span>
              </div>
            </div>
          </div>

          <div className="bg-black/40 rounded-2xl p-6 border border-white/5 hover:border-emerald-500/50 hover:shadow-[0_0_30px_rgba(16,185,129,0.15)] transition-all duration-300 group">
            <div className="flex items-center gap-3 mb-5">
              <div className="bg-emerald-500/20 p-2 rounded-lg group-hover:scale-110 transition-transform">
                 <span className="block w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.8)]" />
              </div>
              <h4 className="font-bold text-slate-200 tracking-wider">Quick Sort</h4>
            </div>
            <div className="space-y-3 text-sm font-medium">
              <div className="flex justify-between border-b border-white/5 pb-2">
                <span className="text-slate-500">Best Case</span>
                <span className="font-mono text-emerald-400 bg-emerald-400/10 px-2 py-0.5 rounded">O(n log n)</span>
              </div>
              <div className="flex justify-between border-b border-white/5 pb-2">
                <span className="text-slate-500">Average</span>
                <span className="font-mono text-blue-400 bg-blue-400/10 px-2 py-0.5 rounded">O(n log n)</span>
              </div>
              <div className="flex justify-between pt-1">
                <span className="text-slate-500">Worst Case</span>
                <span className="font-mono text-red-400 bg-red-400/10 px-2 py-0.5 rounded">O(n²)</span>
              </div>
            </div>
          </div>

          <div className="bg-black/40 rounded-2xl p-6 border border-white/5 hover:border-fuchsia-500/50 hover:shadow-[0_0_30px_rgba(217,70,239,0.15)] transition-all duration-300 group">
            <div className="flex items-center gap-3 mb-5">
              <div className="bg-fuchsia-500/20 p-2 rounded-lg group-hover:scale-110 transition-transform">
                 <span className="block w-2.5 h-2.5 rounded-full bg-fuchsia-400 shadow-[0_0_10px_rgba(232,121,249,0.8)]" />
              </div>
              <h4 className="font-bold text-slate-200 tracking-wider">Merge Sort</h4>
            </div>
            <div className="space-y-3 text-sm font-medium">
              <div className="flex justify-between border-b border-white/5 pb-2">
                <span className="text-slate-500">Best Case</span>
                <span className="font-mono text-emerald-400 bg-emerald-400/10 px-2 py-0.5 rounded">O(n log n)</span>
              </div>
              <div className="flex justify-between border-b border-white/5 pb-2">
                <span className="text-slate-500">Average</span>
                <span className="font-mono text-blue-400 bg-blue-400/10 px-2 py-0.5 rounded">O(n log n)</span>
              </div>
              <div className="flex justify-between pt-1">
                <span className="text-slate-500">Worst Case</span>
                <span className="font-mono text-blue-400 bg-blue-400/10 px-2 py-0.5 rounded">O(n log n)</span>
              </div>
            </div>
          </div>
        </div>
      </motion.div>
      </div>
    </div>
  );
}

export default SortingVisualizer;