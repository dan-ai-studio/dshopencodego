/**
 * Every DSH package the source reaches must be a declared peer.
 *
 * DSH's compatibility gate decides on `engines.dsh` when the plugin declares
 * it, and only falls back to `peerDependencies` when it does not, so a package
 * the source imports but the manifest omits is one the declaration cannot
 * describe: a rename
 * or removal on the host side then surfaces as a runtime failure instead of a
 * load-time refusal. Type-only imports and `declare module` augmentations count
 * — they bind the host's Context and SlotMap shapes just as much.
 */
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import packageJson from '../package.json' with { type: 'json' }

const SOURCE_ROOT = new URL('../src/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const path = join(directory, entry.name)
    if (entry.isDirectory()) return sourceFiles(path)
    return /\.tsx?$/.test(entry.name) ? [path] : []
  })
}

function packagesUsedInSource(): Set<string> {
  const used = new Set<string>()
  for (const file of sourceFiles(SOURCE_ROOT)) {
    const text = readFileSync(file, 'utf8')
    const specifiers = [
      ...text.matchAll(/(?:from|declare\s+module)\s*'(@deepseek-ai\/[^']+)'/g),
    ]
    for (const [, specifier] of specifiers) {
      // `@deepseek-ai/dsh-foo/client` and `@deepseek-ai/dsh-foo` are one package.
      const [scope, name] = specifier!.split('/')
      const packageName = `${scope}/${name}`
      // schemastery is an ordinary dependency; the host seam is what the
      // compatibility gate governs.
      if (packageName.startsWith('@deepseek-ai/dsh-') || packageName === '@deepseek-ai/cordis') {
        used.add(packageName)
      }
    }
  }
  return used
}

describe('peer coverage', () => {
  it('declares every DSH package the source imports', () => {
    const peers = Object.keys(packageJson.peerDependencies)
    const undeclared = [...packagesUsedInSource()].filter(name => !peers.includes(name)).sort()
    expect(undeclared).toEqual([])
  })

  it('declares no peer the source never reaches', () => {
    const used = packagesUsedInSource()
    const unused = Object.keys(packageJson.peerDependencies)
      .filter(name => name.startsWith('@deepseek-ai/'))
      .filter(name => !used.has(name))
      .sort()
    expect(unused).toEqual([])
  })

  it('supports DSH 0.3.0-alpha.1 and later only', () => {
    // The lower bound is the runtime this build is compiled and verified
    // against. Moving it forward was deliberate: the gate admits whatever the
    // range says, so a range that reached back into the 0.2.3 line would let a
    // runtime this build never ran against load it.
    const dshPeers = Object.entries(packageJson.peerDependencies)
      .filter(([name]) => name.startsWith('@deepseek-ai/dsh-'))
    expect(dshPeers.length).toBeGreaterThan(0)
    for (const [name, range] of dshPeers) {
      expect(range, name).not.toMatch(/0\.1\./)
      expect(range, name).toContain('>=0.3.0-alpha.1')
    }
    expect(packageJson.engines.dsh).not.toMatch(/0\.1\./)
    expect(packageJson.engines.dsh).toContain('>=0.3.0-alpha.1')
    // The upper bound has to close the whole 0.4.0 line, prereleases included:
    // DSH judges with `includePrerelease`, so a plain `<0.4.0` would admit
    // `0.4.0-rc.1` — a major version this plugin has never been verified
    // against. Only `<0.4.0-0` refuses every prerelease of 0.4.0.
    expect(packageJson.engines.dsh).toContain('<0.4.0-0')
    for (const [name, range] of dshPeers) {
      expect(range, name).toContain('<0.4.0-0')
    }
    // cordis is a runtime the host provides, not one this project bundles, so
    // its range has to cover every DSH build `engines.dsh` admits. The vendor
    // went stable at 4.2.0 in 0.3.0-rc.1, while 0.3.0-alpha.1 still shipped
    // 4.2.0-alpha.4 — pinning either end would make the other uninstallable.
    expect(packageJson.peerDependencies['@deepseek-ai/cordis']).toBe('>=4.2.0-alpha.4 <4.3.0-0')
  })
})
