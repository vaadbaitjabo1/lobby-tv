// Missing functions on old smart-TV browsers (Tizen / webOS run old Chromium).
// Imported first in main.jsx. Syntax is down-levelled by the build (see vite.config.js).

const define = (obj, name, value) => {
  if (!obj[name]) Object.defineProperty(obj, name, { value, configurable: true, writable: true })
}

if (typeof globalThis === 'undefined') window.globalThis = window

define(Object, 'fromEntries', entries => {
  const out = {}
  for (const [k, v] of entries) out[k] = v
  return out
})

define(Array.prototype, 'flat', function flat(depth = 1) {
  return this.reduce((acc, v) =>
    acc.concat(Array.isArray(v) && depth > 0 ? flat.call(v, depth - 1) : [v]), [])
})
define(Array.prototype, 'flatMap', function (fn, thisArg) {
  return this.map(fn, thisArg).flat()
})
define(Array.prototype, 'at', function (i) {
  return this[i < 0 ? this.length + Math.trunc(i) : Math.trunc(i)]
})

define(String.prototype, 'trimStart', function () { return this.replace(/^\s+/, '') })
define(String.prototype, 'trimEnd',   function () { return this.replace(/\s+$/, '') })
define(String.prototype, 'replaceAll', function (search, repl) {
  if (search instanceof RegExp) return this.replace(search, repl)
  const escaped = String(search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return this.replace(new RegExp(escaped, 'g'), repl)
})

define(Promise.prototype, 'finally', function (fn) {
  return this.then(
    v => Promise.resolve(fn()).then(() => v),
    e => Promise.resolve(fn()).then(() => { throw e }),
  )
})
define(Promise, 'allSettled', promises => Promise.all(Array.from(promises, p =>
  Promise.resolve(p).then(
    value => ({ status: 'fulfilled', value }),
    reason => ({ status: 'rejected', reason }),
  ))))

define(window, 'queueMicrotask', fn => { Promise.resolve().then(fn) })
