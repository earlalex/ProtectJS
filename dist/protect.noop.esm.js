/*! ProtectJS v3.0.0 | (c) Earl Alexander | MIT License */
var p="3.0.0-noop";function u(r,t){return t}function a(){return Object.freeze({mode:"off",onViolation:"silent"})}function l(){return Object.freeze({mode:"off",onViolation:"silent"})}function d(r){return r}function m(){return()=>!0}function S(){return r=>({ok:!0,data:r})}function x(r,t){return{ok:!0,data:t}}function b(r,t){return t}function g(r){return r&&typeof r=="object"?{...r}:r}function h(r){let t=r,c=0,e=[];return{get:()=>t,peek:()=>t,get version(){return c},set(o){if(Object.is(t,o))return t;let i=t;t=o,c++;for(let n=0;n<e.length;n++)e[n](t,i);return t},update(o){return this.set(o(t))},subscribe(o){return e.push(o),()=>{let i=e.indexOf(o);i!==-1&&e.splice(i,1)}},toJSON:()=>t}}function O(r){let t={...r},c=[];return{get:e=>t[e],set(e,o){let i=t[e];if(Object.is(i,o))return!1;t[e]=o;for(let n=0;n<c.length;n++)c[n](e,o,i);return!0},batch(e){return e(this)},subscribe(e,o){let i=typeof e=="function"?e:(n,s,f)=>{n===e&&o(s,f,n)};return c.push(i),()=>{let n=c.indexOf(i);n!==-1&&c.splice(n,1)}},snapshot:()=>({...t}),toJSON:()=>({...t})}}u.VERSION=p;u.configure=a;u.getConfig=l;u.defineContract=d;u.validate=x;u.boundary=b;u.signal=h;u.store=O;u.toPlain=g;var _=u;export{p as VERSION,u as __Protect__,S as compileSchema,m as compileValidator,a as configureProtect,b as createBoundary,O as createReactiveStore,h as createSignal,_ as default,d as defineContract,l as getProtectConfig,g as toPlain,x as validateBoundary};
/**
 * ProtectJS v3.0.0 — Zero-Overhead Production Strip Entry (`protectjs/noop`)
 *
 * Alias `protectjs` -> `protectjs/noop` in production builds when TypeScript / JSDoc
 * already verifies internal contracts at compile time. Compiles down to < 200 bytes gzipped
 * with ZERO Proxy or wrapper overhead!
 *
 * @license MIT
 */
