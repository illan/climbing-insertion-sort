// A small fake terminal that runs the Node.js scripts from src/ in a Web Worker.
'use strict';

(() => {
  // Script sources: the local copy when the repository root is served (local testing),
  // otherwise the files on GitHub, so the page always runs the current src/.
  const SOURCES = [
    '../src/',
    'https://raw.githubusercontent.com/illan/climbing-insertion-sort/main/src/',
  ];

  // Files in src/ (paths relative to src/, which is the terminal's working directory).
  const FILES = [
    'sort.js',
    'bench/bench.js',
    'bench/operation-counts.js',
    'bench/statistics.js',
    'bench/analysis.js',
    'bench/timing.js',
  ];

  // One-click buttons above the terminal.
  const QUICK = [
    ['node bench/bench.js', 'Quick timing at n = 8000, a few seconds'],
    ['node bench/operation-counts.js', 'Comparisons and moves (README 6.1)'],
    ['node bench/statistics.js', 'Picks, swaps, fraction larger, termination (README 2 and 3)'],
    ['node bench/analysis.js', 'Recurrences and the shift identity (README 2 and 4)'],
    ['node bench/timing.js --quick', 'Timing (README 6.2 and 6.3); can take a minute or more'],
  ];

  const output = document.getElementById('output');
  const input = document.getElementById('input');
  const inputLine = document.getElementById('input-line');
  const body = document.getElementById('term-body');
  const stopBtn = document.getElementById('stop');
  const quick = document.getElementById('quick');

  const cache = {};
  const history = [];
  let histPos = 0;
  let worker = null;

  // --- Output -----------------------------------------------------------------
  function print(text = '', cls = '') {
    const atBottom = body.scrollHeight - body.scrollTop - body.clientHeight < 40;
    for (const line of String(text).split('\n')) {
      const div = document.createElement('div');
      if (cls) div.className = cls;
      div.textContent = line;
      output.appendChild(div);
    }
    if (atBottom) body.scrollTop = body.scrollHeight;
  }

  function setRunning(running) {
    inputLine.classList.toggle('hidden', running);
    stopBtn.disabled = !running;
    for (const b of quick.querySelectorAll('button')) b.disabled = running;
    if (!running) { input.focus({ preventScroll: true }); body.scrollTop = body.scrollHeight; }
  }

  // --- Files ------------------------------------------------------------------
  // Accepts "bench/x.js", "./bench/x.js", "src/bench/x.js" and "x.js" (if unique in bench/).
  function normalize(p) {
    p = p.replace(/^\.\//, '').replace(/^src\//, '');
    if (FILES.includes(p)) return p;
    if (FILES.includes(p + '.js')) return p + '.js';
    const m = FILES.filter((f) => f.endsWith('/' + p) || f.endsWith('/' + p + '.js'));
    return m.length === 1 ? m[0] : null;
  }

  async function fetchFile(path) {
    if (cache[path] !== undefined) return cache[path];
    let lastErr;
    for (const base of SOURCES) {
      try {
        const res = await fetch(base + path, { cache: 'no-cache' });
        if (res.ok) return (cache[path] = await res.text());
        lastErr = new Error(`HTTP ${res.status}`);
      } catch (err) { lastErr = err; }
    }
    throw new Error(`could not load src/${path} (${lastErr && lastErr.message})`);
  }

  // --- Commands ---------------------------------------------------------------
  const commands = {
    help() {
      print('Commands:', 'dim');
      print('  ls [dir]             list files (cwd is src/)');
      print('  cat <file>           show a file');
      print('  node <file> [args]   run a script, e.g. node bench/statistics.js');
      print('  clear                clear the screen');
      print('  help                 this help');
      print('Ctrl+C or the Stop button interrupts a running script. Up/Down browse history.', 'dim');
    },

    ls(args) {
      const dir = (args[0] || '').replace(/^\.\/?/, '').replace(/^src\/?/, '').replace(/\/$/, '');
      const entries = new Set();
      for (const f of FILES) {
        if (dir && !f.startsWith(dir + '/')) continue;
        const rest = dir ? f.slice(dir.length + 1) : f;
        entries.add(rest.includes('/') ? rest.split('/')[0] + '/' : rest);
      }
      if (!entries.size) return print(`ls: cannot access '${args[0]}': No such file or directory`, 'err');
      print([...entries].sort().join('\n'));
    },

    async cat(args) {
      if (!args[0]) return print('usage: cat <file>', 'err');
      const p = normalize(args[0]);
      if (!p) return print(`cat: ${args[0]}: No such file`, 'err');
      try { print(await fetchFile(p)); } catch (err) { print('cat: ' + err.message, 'err'); }
    },

    clear() { output.textContent = ''; },

    async node(args) {
      if (!args[0]) return print('usage: node <file> [args]', 'err');
      const p = normalize(args[0]);
      if (!p) return print(`Error: Cannot find module '${args[0]}'`, 'err');

      setRunning(true);
      print('loading sources…', 'dim');
      let files;
      try {
        // Load every file so require() works synchronously inside the worker.
        const texts = await Promise.all(FILES.map(fetchFile));
        files = Object.fromEntries(FILES.map((f, i) => [f, texts[i]]));
      } catch (err) {
        print(err.message, 'err');
        return setRunning(false);
      }
      output.lastChild.remove();   // drop "loading sources…"

      await new Promise((resolve) => {
        worker = new Worker('worker.js');
        const done = (msg, cls) => { worker.terminate(); worker = null; print(msg, cls); resolve(); };
        worker.onmessage = (e) => {
          const m = e.data;
          if (m.type === 'out') print(m.text);
          else if (m.type === 'err') print(m.text, 'err');
          else if (m.type === 'exit') {
            done(`[exit ${m.code} · ${(m.ms / 1000).toFixed(2)} s]`, m.code === 0 ? 'ok' : 'err');
          }
        };
        worker.onerror = (e) => { e.preventDefault(); done(e.message || 'worker error', 'err'); };
        stopBtn.onclick = () => done('^C interrupted', 'err');
        worker.postMessage({ path: p, files, argv: args.slice(1) });
      });
      setRunning(false);
    },
  };

  async function run(line) {
    print('$ ' + line, 'cmd');
    const parts = line.trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return;
    const [cmd, ...args] = parts;
    if (commands[cmd]) await commands[cmd](args);
    else print(`${cmd}: command not found (try "help")`, 'err');
  }

  // --- Input ------------------------------------------------------------------
  input.addEventListener('keydown', async (e) => {
    if (e.key === 'Enter') {
      const line = input.value;
      input.value = '';
      if (line.trim()) { history.push(line); }
      histPos = history.length;
      await run(line);
    } else if (e.key === 'ArrowUp') {
      if (histPos > 0) input.value = history[--histPos];
      e.preventDefault();
    } else if (e.key === 'ArrowDown') {
      histPos = Math.min(history.length, histPos + 1);
      input.value = history[histPos] || '';
      e.preventDefault();
    } else if (e.key === 'Tab') {
      e.preventDefault();
      const m = input.value.match(/^(.*\s)(\S*)$/);
      if (!m) return;
      const hits = FILES.filter((f) => f.startsWith(m[2]));
      if (hits.length === 1) input.value = m[1] + hits[0];
      else if (hits.length > 1) print(hits.join('  '), 'dim');
    } else if (e.key === 'l' && e.ctrlKey) {
      e.preventDefault();
      commands.clear();
    }
  });

  document.addEventListener('keydown', (e) => {
    if (worker && e.key === 'c' && e.ctrlKey && !window.getSelection().toString()) {
      e.preventDefault();
      stopBtn.click();
    }
  });

  body.addEventListener('click', () => {
    if (!window.getSelection().toString() && !inputLine.classList.contains('hidden')) input.focus();
  });

  for (const [cmd, title] of QUICK) {
    const b = document.createElement('button');
    b.textContent = cmd;
    b.title = title;
    b.onclick = () => { if (!worker) { history.push(cmd); histPos = history.length; run(cmd); } };
    quick.appendChild(b);
  }

  print('Climbing insertion sort: benchmark terminal', 'ok');
  print('Scripts run unchanged from src/ in a Web Worker. Type "help", or click a command above.', 'dim');
  print('');
  input.focus({ preventScroll: true });
})();
