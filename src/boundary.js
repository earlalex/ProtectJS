/**
 * ProtectJS v3.2.0 — Pure Boundary Validation Entry (`protectjs/boundary`)
 *
 * Strictly schema & edge validation ONLY — zero class wrappers, zero Proxies,
 * and zero reactive signal/store code for minimal bundle footprint.
 *
 * @license MIT
 */

export {
  VERSION,
  configureProtect,
  getProtectConfig,
  getProtectDiagnostics,
  clearProtectDiagnostics,
  describeValueType,
  toPlain,
} from './shared.js';

export {
  defineContract,
  isValidTypeDescriptor,
  compileValidator,
  compileSchema,
  validateBoundary,
  createBoundary,
  createSelfHealingBoundary,
  literal,
  oneOf,
  arrayOf,
  optional,
  nullable,
  plainObject,
  discriminatedUnion,
  lazy,
  refine,
  pattern,
  range,
  minLength,
  maxLength,
  email,
} from './validators.js';
