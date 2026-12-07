/**
 * ProtectJS v3.0.0 — Lightweight Boundary-Only Entry (`protectjs/boundary`)
 *
 * For TypeScript & modern JS apps following "Validate at the boundaries":
 * Zero class wrappers, zero Proxies — just ultra-fast pre-compiled boundary
 * validation (`compileValidator`, `compileSchema`, `validateBoundary`, `createBoundary`)
 * and Zero-Proxy reactive signals (`createSignal`, `createReactiveStore`).
 *
 * @license MIT
 */

export {
  VERSION,
  configureProtect,
  getProtectConfig,
  defineContract,
  describeValueType,
  isValidTypeDescriptor,
  compileValidator,
  compileSchema,
  validateBoundary,
  createBoundary,
  createSignal,
  createReactiveStore,
  toPlain,
} from './core.js';
