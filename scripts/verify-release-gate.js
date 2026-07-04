#!/usr/bin/env node

const fs = require('fs')
const path = require('path')

const repoRoot = path.resolve(__dirname, '..')

const requiredFiles = [
  'README.md',
  'CHANGELOG.md',
  'CONTRIBUTING.md',
  'SECURITY.md',
  'LICENSE',
  'package.json',
  'src/core.js',
  'src/protocol.js',
  'src/task-state-machine.js',
  'src/server.js',
  'public/index.html',
  'test/core.test.js',
  'scripts/server-smoke.js',
  'scripts/verify-release-gate.js',
]

const forbiddenEntries = [
  '.env',
  '.env.local',
  'data',
  'node_modules',
  'logs',
  'coverage',
]

function fail(message) {
  console.error(`[verify] ${message}`)
  process.exitCode = 1
}

function readText(relativePath) {
  return fs.readFileSync(path.join(repoRoot, relativePath), 'utf8')
}

function assertFile(relativePath) {
  const absolutePath = path.join(repoRoot, relativePath)
  if (!fs.existsSync(absolutePath) || !fs.statSync(absolutePath).isFile()) {
    fail(`missing required file: ${relativePath}`)
  }
}

function assertNoForbiddenEntries() {
  for (const entry of forbiddenEntries) {
    if (fs.existsSync(path.join(repoRoot, entry))) {
      fail(`forbidden entry in repository root: ${entry}`)
    }
  }
}

function assertPackageContract() {
  const pkg = JSON.parse(readText('package.json'))
  if (pkg.name !== 'orchclaw-lite') fail('package.json name must be orchclaw-lite')
  if (pkg.private !== false) fail('package.json must declare private: false')
  if (pkg.license !== 'MIT') fail('package.json must declare MIT license')
  if (!pkg.scripts?.start) fail('package.json must expose npm start')
  if (!pkg.scripts?.test) fail('package.json must expose npm test')
  if (!pkg.scripts?.smoke) fail('package.json must expose npm run smoke')
  if (!pkg.scripts?.verify) fail('package.json must expose npm run verify')
  if (!pkg.scripts?.['release-gate']) fail('package.json must expose npm run release-gate')
  if (pkg.dependencies && Object.keys(pkg.dependencies).length > 0) {
    fail('orchclaw-lite must keep zero runtime dependencies')
  }
}

function assertDocsContract() {
  const readme = readText('README.md')
  const contributing = readText('CONTRIBUTING.md')
  const security = readText('SECURITY.md')
  const license = readText('LICENSE')
  const changelog = readText('CHANGELOG.md')

  for (const phrase of [
    'Quick Start',
    'Demo Flow',
    'What is included',
    'What is not included',
    'Project Map',
    'Extraction Principles',
    'Roadmap',
    'Link to Core',
  ]) {
    if (!readme.includes(phrase)) fail(`README.md missing section: ${phrase}`)
  }
  if (!readme.includes('OrchClaw Lite')) fail('README.md must use OrchClaw Lite branding')
  if (!contributing.includes('Local Checks')) fail('CONTRIBUTING.md must document local checks')
  if (!security.includes('Supported Scope')) fail('SECURITY.md must define supported scope')
  if (!license.includes('MIT License')) fail('LICENSE must contain the MIT license text')
  if (!/##\s+0\.1\.0/.test(changelog)) fail('CHANGELOG.md must contain 0.1.0 release entry')
}

function assertRuntimeContract() {
  const server = readText('src/server.js')
  if (!server.includes('validatePublicMessage')) fail('src/server.js must wire validatePublicMessage')
  if (!server.includes('/submit')) fail('src/server.js must expose task submit route')
  const core = readText('src/core.js')
  if (!core.includes('submitTask') || !core.includes('reviewTask')) {
    fail('src/core.js must implement submitTask and reviewTask')
  }
}

function assertSensitiveTextNotPresent() {
  const patterns = [
    /ADMIN_PASSWORD/i,
    /ORCHCLAW_JWT_SECRET/i,
    /HUB_TOKEN/i,
    /MOONSHOT_API_KEY/i,
    /OPENAI_API_KEY/i,
  ]
  for (const file of requiredFiles.filter(f => /\.(md|json|js|html)$/.test(f) && f !== 'scripts/verify-release-gate.js')) {
    const text = readText(file)
    for (const pattern of patterns) {
      if (pattern.test(text)) fail(`sensitive token appears in ${file}`)
    }
  }
}

function main() {
  for (const file of requiredFiles) assertFile(file)
  assertNoForbiddenEntries()
  assertPackageContract()
  assertDocsContract()
  assertRuntimeContract()
  assertSensitiveTextNotPresent()

  if (process.exitCode) return
  console.log('[verify] release contract ok')
}

main()
