# Contributing to ProtectJS

Thank you for your interest in contributing to **ProtectJS**! Whether you are fixing an edge case, improving TypeScript types, writing documentation, or adding browser playground examples, your help makes ProtectJS stronger for everyone.

---

## Guiding Principles

1. **Zero Runtime Dependencies:** `src/protect.js` must NEVER import external runtime packages. Dev tooling (`esbuild`, `typescript`) stays strictly in `devDependencies`.
2. **Universal Runtime Compatibility:** Never rely on browser-only globals (`window`, `document`) or Node-only APIs (`process`, `fs`) inside `src/protect.js` without safe guards. Always target `globalThis`.
3. **Lean Footprint:** Keep `dist/protect.min.js` compact and avoid unnecessary abstractions.
4. **Safe Error Messages:** Errors should explain *what* failed and *which type* was expected vs. received — never interpolate raw user inputs or secrets into error strings.
5. **No Regressions:** Every new feature or bug fix requires automated test coverage and updated TypeScript definitions (`types/index.d.ts`) where applicable.

---

## Local Development Setup

**Prerequisites:** Node.js `>= 18.0.0`

```bash
# 1. Fork the repository on GitHub, then clone your fork
git clone https://github.com/<your-username>/ProtectJS.git
cd ProtectJS

# 2. Install dev dependencies (esbuild + typescript)
npm install

# 3. Verify everything passes before making changes
npm run verify
```

### Available Scripts

| Command | Purpose |
| :--- | :--- |
| `npm run build` | Compiles `src/protect.js` into `dist/protect.esm.js`, `dist/protect.cjs`, `dist/protect.min.js`, and syncs `js/protect.min.js`. |
| `npm run typecheck` | Runs `tsc --noEmit` against `types/index.d.ts` and `tests/types.test.ts`. |
| `npm test` | Executes native `node:test` suites (`tests/protect.test.mjs`) and CommonJS smoke tests (`tests/cjs.test.cjs`). |
| `npm run verify` | Runs `build` + `typecheck` + `test` end-to-end. |

---

## Pull Request Process

1. Create a descriptive branch from `main`:
   - `feat/<short-name>` for new features
   - `fix/<short-name>` for bug fixes
   - `docs/<short-name>` for documentation or playground improvements
2. Keep changes focused and well-scoped — prefer small, reviewable PRs.
3. Update `types/index.d.ts` and `tests/types.test.ts` if you modify public APIs or `__Interface__` schema syntax.
4. Run `npm run verify` and confirm 100% pass rate with zero warnings.
5. Update `CHANGELOG.md` under an `Unreleased` heading if appropriate.
6. Open a Pull Request describing the **problem**, **solution**, and **verification steps**.

---

## Reporting Bugs & Security Issues

- **General Bugs / Feature Requests:** Open a GitHub Issue with a minimal reproducible code snippet, runtime version (Browser/Node/Bun/Deno), and expected vs. actual behavior.
- **Security Vulnerabilities:** Please do not disclose security bypasses publicly in an issue before maintainers have had a chance to patch them. Contact the maintainer privately via GitHub Security Advisories.

---

## Code of Conduct

Participation in this project is governed by the [Code of Conduct](./CODE_OF_CONDUCT.md). Be constructive, respectful, and welcoming to contributors of all experience levels.
