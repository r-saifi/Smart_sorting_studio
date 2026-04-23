import React, { useState, useEffect, useRef } from "react";
import { Bar } from "react-chartjs-2";
import { motion, AnimatePresence } from "framer-motion";
import { 
  Activity, 
  Info,
  BarChart,
  Settings2,
  StopCircle,
  Play,
  Sun,
  Moon,
  Zap,
  BarChart2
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

// Global Chart configuration 
ChartJS.defaults.font.family = "'Inter', sans-serif";

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

// Missing Chart Configuration
const commonChartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
        legend: { display: false },
        tooltip: {
            padding: 12,
            titleFont: { size: 14, family: "'Inter', sans-serif" },
            bodyFont: { size: 13, family: "'Inter', sans-serif" },
            displayColors: false,
            borderWidth: 1,
            callbacks: {
                label: function(context) {
                    return context.parsed.y.toFixed(2) + ' ms';
                }
            }
        }
    },
    scales: {
        y: {
            beginAtZero: true,
            grid: { drawBorder: false },
            ticks: { font: { size: 12 } }
        },
        x: {
            grid: { display: false },
            ticks: { display: false }
        }
    }
};

function SortingVisualizer() {
  const [input, setInput] = useState("");
  const [error, setError] = useState(null);
  const [isDark, setIsDark] = useState(false); // Theme State
  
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

  // Toggle document root classes for Tailwind dark mode
  useEffect(() => {
    if (isDark) {
      document.documentElement.classList.add('dark');
      ChartJS.defaults.color = "#94a3b8"; // Slate 400 for dark chart labels
      ChartJS.defaults.scale.grid.color = "rgba(148, 163, 184, 0.1)";
    } else {
      document.documentElement.classList.remove('dark');
      ChartJS.defaults.color = "#475569"; // Slate 600 for light chart labels
      ChartJS.defaults.scale.grid.color = "rgba(100, 116, 139, 0.1)";
    }
  }, [isDark]);

  const toggleTheme = () => setIsDark(!isDark);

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
        if (!swapped) {
            for(let x = 0; x < a.length - i; x++) yield { type: 'sorted', index: x };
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
      yield { type: 'compare', indices: [high] }; 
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
        yield { type: 'compare', indices: [k, Math.min(r, m+1+j)] }; 
        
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
      
      if (l === 0 && r === arr.length - 1) {
          for(let x=0; x<=r; x++) yield { type: 'sorted', index: x };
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
        if (a[j] > a[j + 1]) [a[j], a[j + 1]] = [a[j + 1], a[j]];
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

    let initialArr = initVisualArray();
    if (!initialArr || !initialArr.length) return;

    let arr = parseInput();

    let bubbleRes = bubbleSortPure(arr);
    
    let startQ = performance.now();
    quickSortPure(arr);
    let quickTime = performance.now() - startQ;

    let startM = performance.now();
    mergeSortPure(arr);
    let mergeTime = performance.now() - startM;

    setTimes({ bubble: bubbleRes.time, quick: quickTime, merge: mergeTime });
    
    const sortedRender = bubbleRes.result.map((val, idx) => ({
      id: `id-${idx}-${val}-${Math.random()}`,
      val,
      state: 'sorted' 
    }));
    setVisualArray(sortedRender);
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
        next = next.map(item => item.state === 'sorted' ? item : { ...item, state: 'idle' });

        if (step.type === 'compare') {
            step.indices.forEach(i => {
                if(next[i] && next[i].state !== 'sorted') next[i].state = 'comparing';
            });
        } else if (step.type === 'swap') {
            let [i, j] = step.indices;
            if(next[i]) next[i].state = 'swapping';
            if(next[j]) next[j].state = 'swapping';
            let temp = next[i];
            next[i] = next[j];
            next[j] = temp;
        } else if (step.type === 'overwrite') {
            let k = step.index;
            let newItem = step.item;
            next[k] = { id: `id-${k}-${newItem.val}-${Math.random()}`, val: newItem.val, state: 'swapping' };
        } else if (step.type === 'sorted') {
            if (step.index !== undefined && next[step.index]) next[step.index].state = 'sorted';
        }
        return next;
      });

      await sleep(speed);
      if (signal.aborted) break;
    }

    if (!signal.aborted) {
        setVisualArray(prev => prev.map(item => ({ ...item, state: 'sorted' })));
    }
    
    setIsSorting(false);
  };

  const handleVisualSort = (type) => {
    let arr = initVisualArray();
    if (!arr) return;

    if (abortControllerRef.current) abortControllerRef.current.abort();

    let generator;
    if (type === "bubble") generator = bubbleSortGenerator(arr);
    if (type === "quick") generator = quickSortGenerator(arr);
    if (type === "merge") generator = mergeSortGenerator(arr);
    
    if(generator) playAnimation(generator);
  };

  const getChartOptions = () => ({
      ...commonChartOptions,
      plugins: {
          ...commonChartOptions.plugins,
          tooltip: {
             ...commonChartOptions.plugins.tooltip,
             backgroundColor: isDark ? "rgba(15, 23, 42, 0.9)" : "rgba(255, 255, 255, 0.9)",
             titleColor: isDark ? "#f8fafc" : "#0f172a",
             bodyColor: isDark ? "#cbd5e1" : "#334155",
             borderColor: isDark ? "rgba(255,255,255,0.1)" : "rgba(0,0,0,0.1)",
          }
      }
  });

  return (
    <div className={`min-h-screen relative transition-colors duration-300 ${isDark ? 'bg-slate-950 text-slate-300' : 'bg-slate-50 text-slate-800'}`}>
      
      {/* Navbar / Theme Toggle */}
      <div className="absolute top-4 right-4 sm:top-6 sm:right-8 z-50">
        <button 
          onClick={toggleTheme}
          className="p-3 rounded-full formal-panel flex items-center justify-center hover:scale-105 transition-transform"
          aria-label="Toggle Theme"
        >
          {isDark ? <Sun className="w-5 h-5 text-amber-400" /> : <Moon className="w-5 h-5 text-indigo-600" />}
        </button>
      </div>

      <div className="py-12 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto flex flex-col gap-8">
        {/* HEADER SECTION */}
        <motion.div 
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, ease: "easeOut" }}
          className="text-center mt-6"
        >
          <div className={`inline-flex items-center justify-center p-4 mb-6 rounded-2xl border transition-colors ${isDark ? 'bg-indigo-500/10 border-indigo-500/20' : 'bg-indigo-50 border-indigo-100'}`}>
            <Activity className={`w-8 h-8 ${isDark ? 'text-indigo-400' : 'text-indigo-600'}`} />
          </div>
          <h1 className="text-4xl md:text-5xl lg:text-6xl font-extrabold tracking-tight mb-4">
            Smart Sorting <span className={isDark ? "text-indigo-400" : "text-indigo-600"}>Studio</span>
          </h1>
          <p className="text-lg max-w-2xl mx-auto opacity-70">
            A professional visualization toolkit for understanding algorithmic sorting mechanics and performance metrics.
          </p>
        </motion.div>

        {/* INPUT & CONTROLS SECTION */}
        <motion.div 
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.6, delay: 0.2 }}
          className="formal-panel p-6 md:p-8"
        >
          <div className="flex flex-col gap-6">
            <div className="flex flex-col md:flex-row gap-6 items-start md:items-end">
              <div className="w-full lg:w-2/3 relative">
                <label className="block text-sm font-semibold mb-2 ml-1 opacity-80">Data Input Array</label>
                <input
                  type="text"
                  placeholder="e.g. 5, 8, 3, 2, 9, 1, 4, 7"
                  value={input}
                  onChange={(e) => { setInput(e.target.value); setError(null); }}
                  disabled={isSorting}
                  className="formal-input"
                />
                <AnimatePresence>
                  {error && (
                    <motion.p 
                      initial={{ opacity: 0, y: -10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      className="absolute -bottom-6 left-2 text-red-500 text-sm flex items-center gap-1 font-medium"
                    >
                      <Info className="w-4 h-4" /> {error}
                    </motion.p>
                  )}
                </AnimatePresence>
              </div>
              
              <div className="w-full lg:w-1/3">
                  <label className="block text-sm font-semibold mb-2 ml-1 flex items-center gap-2 opacity-80">
                      <Settings2 className="w-4 h-4" /> Delay Timing
                  </label>
                  <div className={`flex items-center gap-4 rounded-xl px-4 py-3 border transition-colors ${isDark ? 'bg-slate-900 border-slate-700' : 'bg-slate-50 border-slate-200'}`}>
                      <span className="text-xs font-medium opacity-60">Fast</span>
                      <input 
                          type="range" 
                          min="50" 
                          max="1000" 
                          step="50"
                          value={speed} 
                          onChange={(e) => setSpeed(Number(e.target.value))}
                          disabled={isSorting}
                          className="w-full accent-indigo-500"
                          style={{ direction: 'rtl' }}
                      />
                      <span className="text-xs font-medium opacity-60">Slow</span>
                  </div>
              </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mt-4">
              <button onClick={() => handleVisualSort("bubble")} disabled={isSorting} className="btn-secondary">
                <span className={`w-2 h-2 rounded-full ${isDark ? 'bg-blue-400' : 'bg-blue-500'}`} />
                Bubble Sort
              </button>
              <button onClick={() => handleVisualSort("quick")} disabled={isSorting} className="btn-secondary">
                <span className={`w-2 h-2 rounded-full ${isDark ? 'bg-emerald-400' : 'bg-emerald-500'}`} />
                Quick Sort
              </button>
              <button onClick={() => handleVisualSort("merge")} disabled={isSorting} className="btn-secondary">
                <span className={`w-2 h-2 rounded-full ${isDark ? 'bg-purple-400' : 'bg-purple-500'}`} />
                Merge Sort
              </button>
              
              {isSorting ? (
                  <button onClick={stopAnimation} className="btn-secondary text-red-600 hover:text-red-700 border-red-200 hover:bg-red-50 dark:text-red-400 dark:border-red-900/50 dark:hover:bg-red-900/20">
                    <StopCircle className="w-5 h-5" /> Cancel Action
                  </button>
              ) : (
                  <button onClick={compareAll} className="btn-primary">
                    <Zap className="w-4 h-4" /> Compare All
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
              className="formal-panel p-6"
            >
              <div className="flex items-center gap-2 mb-8 opacity-90 border-b pb-4 border-slate-200 dark:border-slate-800">
                <BarChart2 className="w-5 h-5 text-indigo-500" />
                <h3 className="font-semibold text-lg">Active Visualization</h3>
              </div>
              
              <div 
                  className={`w-full h-80 rounded-xl border flex items-end justify-center gap-2 pb-8 px-4 overflow-hidden relative shadow-inner transition-colors ${isDark ? 'bg-slate-900/80 border-slate-800' : 'bg-slate-100 border-slate-200'}`}
                  style={{ perspective: '1200px' }}
              >
                  <AnimatePresence mode="popLayout">
                      {visualArray.map((item) => {
                          const isComparing = item.state === 'comparing';
                          const isSwapping = item.state === 'swapping';
                          const isSorted = item.state === 'sorted';
                          
                          const maxVal = Math.max(...visualArray.map(a => a.val));
                          const heightPerc = maxVal === 0 ? 10 : (item.val / maxVal) * 80;

                          // Formal professional colors
                          let baseColors = isDark 
                              ? "bg-slate-700 border-slate-600" 
                              : "bg-slate-300 border-slate-400 text-slate-800";
                              
                          if (isComparing) {
                              baseColors = isDark ? "bg-amber-500 border-amber-400" : "bg-amber-400 border-amber-500 shadow-md text-white";
                          } else if (isSwapping) {
                              baseColors = isDark ? "bg-indigo-500 border-indigo-400" : "bg-indigo-500 border-indigo-600 shadow-lg text-white";
                          } else if (isSorted) {
                              baseColors = isDark ? "bg-emerald-500 border-emerald-400" : "bg-emerald-500 border-emerald-600 shadow-md text-white";
                          } else {
                              if(!isDark) baseColors += " shadow-sm"; // Subtle shadow for light mode idle
                          }

                          return (
                              <motion.div
                                  key={item.id}
                                  layout
                                  initial={{ opacity: 0, y: 50, scale: 0.9 }}
                                  animate={{ 
                                      opacity: 1, 
                                      y: 0,
                                      scale: (isComparing || isSwapping) ? 1.05 : 1,
                                      z: (isComparing || isSwapping) ? 40 : 0, 
                                      rotateX: (isSwapping) ? 5 : 0
                                  }}
                                  exit={{ opacity: 0, scale: 0 }}
                                  transition={{ 
                                      type: "spring", 
                                      stiffness: 400, 
                                      damping: 30,
                                      layout: { duration: speed / 1000 } 
                                  }}
                                  style={{ 
                                      height: `${Math.max(12, heightPerc)}%`,
                                      transformStyle: "preserve-3d"
                                  }}
                                  className={`w-8 sm:w-12 md:w-16 flex items-start justify-center rounded-t-lg border-t-4 border-l border-r font-mono font-bold text-sm md:text-base pt-3 transition-colors duration-200 ${baseColors} ${isDark && !isComparing && !isSwapping && !isSorted ? 'text-slate-300' : ''}`}
                              >
                                  {item.val}
                              </motion.div>
                          )
                      })}
                  </AnimatePresence>
              </div>
              
              {/* Status Guide */}
              <div className="flex flex-wrap items-center justify-center gap-6 mt-6 text-sm font-medium opacity-80">
                  <div className="flex items-center gap-2">
                      <span className={`w-3 h-3 rounded-md ${isDark ? 'bg-slate-700' : 'bg-slate-300'}`}></span>
                      Idle
                  </div>
                  <div className="flex items-center gap-2">
                      <span className={`w-3 h-3 rounded-md ${isDark ? 'bg-amber-500' : 'bg-amber-400'}`}></span>
                      Scanning
                  </div>
                  <div className="flex items-center gap-2">
                      <span className={`w-3 h-3 rounded-md ${isDark ? 'bg-indigo-500' : 'bg-indigo-600'}`}></span>
                      Swapping
                  </div>
                  <div className="flex items-center gap-2">
                      <span className={`w-3 h-3 rounded-md ${isDark ? 'bg-emerald-500' : 'bg-emerald-500'}`}></span>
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
            className="grid grid-cols-1 md:grid-cols-3 gap-6"
          >
            {/* Bubble Chart */}
            <div className="formal-panel p-6 flex flex-col justify-between">
              <div className="flex items-center justify-between mb-6 pb-4 border-b border-slate-100 dark:border-slate-800">
                <h4 className="font-semibold flex items-center gap-2">
                  <span className={`w-3 h-3 rounded bg-blue-500`} />
                  Bubble Map
                </h4>
                {times.bubble !== null && (
                  <span className="text-lg font-mono font-bold text-blue-500">
                    {times.bubble.toFixed(2)}<span className="text-sm opacity-60 ml-1">ms</span>
                  </span>
                )}
              </div>
              <div className="h-40 w-full relative">
                {times.bubble !== null ? (
                  <Bar 
                    data={{
                      labels: [""],
                      datasets: [{
                        data: [times.bubble],
                        backgroundColor: isDark ? "rgba(59, 130, 246, 0.8)" : "rgba(59, 130, 246, 0.6)",
                        hoverBackgroundColor: isDark ? "rgba(59, 130, 246, 1)" : "rgba(59, 130, 246, 0.9)",
                        borderRadius: 4,
                        barPercentage: 0.6
                      }]
                    }} 
                    options={getChartOptions()} 
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center opacity-30">
                    <BarChart className="w-8 h-8 mb-2" />
                    <span className="text-sm">No compute data</span>
                  </div>
                )}
              </div>
            </div>

            {/* Quick Chart */}
            <div className="formal-panel p-6 flex flex-col justify-between">
              <div className="flex items-center justify-between mb-6 pb-4 border-b border-slate-100 dark:border-slate-800">
                <h4 className="font-semibold flex items-center gap-2">
                  <span className={`w-3 h-3 rounded bg-emerald-500`} />
                  Quick Map
                </h4>
                {times.quick !== null && (
                  <span className="text-lg font-mono font-bold text-emerald-500">
                    {times.quick.toFixed(2)}<span className="text-sm opacity-60 ml-1">ms</span>
                  </span>
                )}
              </div>
              <div className="h-40 w-full relative">
                {times.quick !== null ? (
                  <Bar 
                    data={{
                      labels: [""],
                      datasets: [{
                        data: [times.quick],
                        backgroundColor: isDark ? "rgba(16, 185, 129, 0.8)" : "rgba(16, 185, 129, 0.6)",
                        hoverBackgroundColor: isDark ? "rgba(16, 185, 129, 1)" : "rgba(16, 185, 129, 0.9)",
                        borderRadius: 4,
                        barPercentage: 0.6
                      }]
                    }} 
                    options={getChartOptions()} 
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center opacity-30">
                    <BarChart className="w-8 h-8 mb-2" />
                    <span className="text-sm">No compute data</span>
                  </div>
                )}
              </div>
            </div>

            {/* Merge Chart */}
            <div className="formal-panel p-6 flex flex-col justify-between">
              <div className="flex items-center justify-between mb-6 pb-4 border-b border-slate-100 dark:border-slate-800">
                <h4 className="font-semibold flex items-center gap-2">
                  <span className={`w-3 h-3 rounded bg-purple-500`} />
                  Merge Map
                </h4>
                {times.merge !== null && (
                  <span className="text-lg font-mono font-bold text-purple-500">
                    {times.merge.toFixed(2)}<span className="text-sm opacity-60 ml-1">ms</span>
                  </span>
                )}
              </div>
              <div className="h-40 w-full relative">
                {times.merge !== null ? (
                  <Bar 
                    data={{
                      labels: [""],
                      datasets: [{
                        data: [times.merge],
                        backgroundColor: isDark ? "rgba(168, 85, 247, 0.8)" : "rgba(168, 85, 247, 0.6)",
                        hoverBackgroundColor: isDark ? "rgba(168, 85, 247, 1)" : "rgba(168, 85, 247, 0.9)",
                        borderRadius: 4,
                        barPercentage: 0.6
                      }]
                    }} 
                    options={getChartOptions()} 
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center opacity-30">
                    <BarChart className="w-8 h-8 mb-2" />
                    <span className="text-sm">No compute data</span>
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
          className="formal-panel p-6 md:p-8 mt-4"
        >
          <div className="flex items-center gap-3 mb-6 pb-4 border-b border-slate-200 dark:border-slate-800">
            <div className={`p-2 rounded-lg ${isDark ? 'bg-indigo-500/10' : 'bg-indigo-50'}`}>
              <Info className="w-5 h-5 text-indigo-500" />
            </div>
            <h3 className="text-xl font-bold">Algorithm Complexity Guide</h3>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-4">
            {/* Bubble Sort Info */}
            <div className="bg-slate-50 dark:bg-slate-900/50 rounded-xl p-5 border border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2 mb-4">
                <span className={`w-3 h-3 rounded-md bg-blue-500`} />
                <h4 className="font-semibold">Bubble Sort</h4>
              </div>
              <div className="space-y-3 text-sm">
                <div className="flex justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
                  <span className="opacity-70">Best Case</span>
                  <span className="font-mono text-emerald-600 dark:text-emerald-400 font-medium">O(n)</span>
                </div>
                <div className="flex justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
                  <span className="opacity-70">Average</span>
                  <span className="font-mono text-blue-600 dark:text-blue-400 font-medium">O(n²)</span>
                </div>
                <div className="flex justify-between">
                  <span className="opacity-70">Worst Case</span>
                  <span className="font-mono text-red-600 dark:text-red-400 font-medium">O(n²)</span>
                </div>
              </div>
            </div>

            {/* Quick Sort Info */}
            <div className="bg-slate-50 dark:bg-slate-900/50 rounded-xl p-5 border border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2 mb-4">
                <span className={`w-3 h-3 rounded-md bg-emerald-500`} />
                <h4 className="font-semibold">Quick Sort</h4>
              </div>
              <div className="space-y-3 text-sm">
                <div className="flex justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
                  <span className="opacity-70">Best Case</span>
                  <span className="font-mono text-emerald-600 dark:text-emerald-400 font-medium">O(n log n)</span>
                </div>
                <div className="flex justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
                  <span className="opacity-70">Average</span>
                  <span className="font-mono text-blue-600 dark:text-blue-400 font-medium">O(n log n)</span>
                </div>
                <div className="flex justify-between">
                  <span className="opacity-70">Worst Case</span>
                  <span className="font-mono text-red-600 dark:text-red-400 font-medium">O(n²)</span>
                </div>
              </div>
            </div>

            {/* Merge Sort Info */}
            <div className="bg-slate-50 dark:bg-slate-900/50 rounded-xl p-5 border border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2 mb-4">
                <span className={`w-3 h-3 rounded-md bg-purple-500`} />
                <h4 className="font-semibold">Merge Sort</h4>
              </div>
              <div className="space-y-3 text-sm">
                <div className="flex justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
                  <span className="opacity-70">Best Case</span>
                  <span className="font-mono text-emerald-600 dark:text-emerald-400 font-medium">O(n log n)</span>
                </div>
                <div className="flex justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
                  <span className="opacity-70">Average</span>
                  <span className="font-mono text-blue-600 dark:text-blue-400 font-medium">O(n log n)</span>
                </div>
                <div className="flex justify-between">
                  <span className="opacity-70">Worst Case</span>
                  <span className="font-mono text-blue-600 dark:text-blue-400 font-medium">O(n log n)</span>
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