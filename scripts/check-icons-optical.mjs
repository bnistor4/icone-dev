import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { checkIcons, readIconSources, withoutBaseline } from './optical-check.mjs'

try {
  const directory = fileURLToPath(new URL('../packages/icons/svg/', import.meta.url))
  const baseline = JSON.parse(readFileSync(new URL('./optical-check-baseline.json', import.meta.url), 'utf8'))
  const icons = readIconSources(directory)
  const findings = checkIcons(icons)
  const failures = withoutBaseline(findings, baseline)
  if (failures.length) {
    for (const { check, slugs, metric, value, detail } of failures) {
      console.error(`${slugs.join(' / ')}: [${check}] ${metric}=${value} — ${detail}`)
    }
    console.error(`Optical check failed: ${failures.length} new or worsened finding(s).`)
    process.exitCode = 1
  } else {
    console.log(`Optical check passed: ${icons.length} icons at 16/24/48px (${findings.length} baseline findings).`)
  }
} catch (error) {
  console.error(`Optical check failed: ${error.message}`)
  process.exitCode = 1
}
