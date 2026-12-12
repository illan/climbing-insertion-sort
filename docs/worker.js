// Runs one Node-style script from src/ inside a Web Worker.
// Provides minimal shims for console, process, require and module so the
// scripts in src/bench run unchanged in the browser.
'use strict';

self.onmessage = (e) => {
  const { path, files, argv } = e.data;   // files: { 'sort.js': '...', 'bench/x.js': '...' }

  const fmt = (args) => args.map((v) =>
    typeof v === 'string' ? v : (v instanceof Error ? (v.stack || String(v)) : JSON.stringify(v))
  ).join(' ');

  const shimConsole = {
    log: (...a) => self.postMessage({ type: 'out', text: fmt(a) }),
    info: (...a) => self.postMessage({ type: 'out', text: fmt(a) }),
    warn: (...a) => self.postMessage({ type: 'err', text: fmt(a) }),
    error: (...a) => self.postMessage({ type: 'err', text: fmt(a) }),
  };

  const shimProcess = {
    argv: ['node', path, ...argv],
    env: {},
    platform: 'browser',
    version: 'browser',
    exit: (code = 0) => { throw { __exit: code }; },
  };

  // Resolve a require() path relative to the directory of the calling file.
  const resolve = (from, request) => {
    const parts = from.split('/').slice(0, -1);
    for (const p of request.split('/')) {
      if (p === '..') parts.pop();
      else if (p !== '.' && p !== '') parts.push(p);
    }
    let out = parts.join('/');
    if (!out.endsWith('.js')) out += '.js';
    return out;
  };

  const cache = {};
  const load = (file) => {
    if (cache[file]) return cache[file].exports;
    if (!(file in files)) throw new Error(`Cannot find module '${file}'`);
    const module = { exports: {} };
    cache[file] = module;
    const req = (r) => load(resolve(file, r));
    const fn = new Function('require', 'module', 'exports', 'process', 'console', files[file]);
    fn(req, module, module.exports, shimProcess, shimConsole);
    return module.exports;
  };

  const t0 = performance.now();
  let code = 0;
  try {
    load(path);
  } catch (err) {
    if (err && '__exit' in err) code = err.__exit;
    else { shimConsole.error(err && err.stack ? err.stack : String(err)); code = 1; }
  }
  self.postMessage({ type: 'exit', code, ms: performance.now() - t0 });
};
