#!/usr/bin/env node

const assert = require('node:assert/strict')
const { createServer } = require('../src/server')

const HOST = '127.0.0.1'

function listen(server) {
  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, HOST, () => {
      server.off('error', reject)
      resolve(server.address().port)
    })
  })
}

function close(server) {
  if (!server.listening) return Promise.resolve()
  return new Promise((resolve, reject) => {
    server.close(err => (err ? reject(err) : resolve()))
  })
}

async function fetchJson(baseUrl, pathname, options = {}) {
  const res = await fetch(`${baseUrl}${pathname}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  })
  const payload = await res.json()
  if (!res.ok) {
    throw new Error(`${pathname} returned ${res.status}: ${JSON.stringify(payload)}`)
  }
  return payload
}

async function readUntilEvent(reader, eventName, timeoutMs = 2000) {
  const decoder = new TextDecoder()
  const deadline = Date.now() + timeoutMs
  let buffer = ''

  while (Date.now() < deadline) {
    const remainingMs = Math.max(1, deadline - Date.now())
    const read = reader.read()
    const timer = new Promise((_, reject) => {
      setTimeout(() => reject(new Error(`timed out waiting for SSE event: ${eventName}`)), remainingMs)
    })
    const { value, done } = await Promise.race([read, timer])
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    if (buffer.includes(`event: ${eventName}`)) return buffer
  }

  throw new Error(`missing SSE event: ${eventName}`)
}

async function main() {
  const server = createServer()
  let eventsAbort = null

  try {
    const port = await listen(server)
    const baseUrl = `http://${HOST}:${port}`

    const health = await fetchJson(baseUrl, '/api/health')
    assert.deepEqual(health, { ok: true, name: 'orchclaw-lite' })

    const state = await fetchJson(baseUrl, '/api/state')
    assert.equal(state.project.id, 'demo-project')
    assert.equal(state.progress, 33)
    assert.match(state.closeoutReport, /Demo Closeout Report/)
    assert.ok(state.messages.length >= 4)

    const protocol = await fetchJson(baseUrl, '/api/protocol')
    assert.equal(protocol.messageTypes.PROJECT_MESSAGE, 'project:message')

    const taskStateMachine = await fetchJson(baseUrl, '/api/task-state-machine')
    assert.deepEqual(taskStateMachine.transitions.in_progress, ['submitted'])
    assert.deepEqual(taskStateMachine.transitions.reviewing, ['completed', 'returned'])

    eventsAbort = new AbortController()
    const events = await fetch(`${baseUrl}/api/events`, { signal: eventsAbort.signal })
    assert.equal(events.status, 200)
    assert.match(events.headers.get('content-type') || '', /text\/event-stream/)
    const reader = events.body.getReader()

    await readUntilEvent(reader, 'snapshot')

    const messageResult = await fetchJson(baseUrl, '/api/messages', {
      method: 'POST',
      body: JSON.stringify({
        type: 'project:message',
        payload: { projectId: 'demo-project', content: 'ship the slice' },
      }),
    })
    assert.equal(messageResult.progress, 33)
    await readUntilEvent(reader, 'message')

    const submitResult = await fetchJson(baseUrl, '/api/tasks/task-2/submit', { method: 'POST' })
    assert.equal(submitResult.state.tasks.find(task => task.id === 'task-2').status, 'reviewing')
    await readUntilEvent(reader, 'task')

    const approveResult = await fetchJson(baseUrl, '/api/tasks/task-2/review', {
      method: 'POST',
      body: JSON.stringify({ verdict: 'approved' }),
    })
    assert.equal(approveResult.progress, 67)
    assert.equal(approveResult.state.tasks.find(task => task.id === 'task-3').status, 'in_progress')
    await readUntilEvent(reader, 'task')

    const submitThree = await fetchJson(baseUrl, '/api/tasks/task-3/submit', { method: 'POST' })
    assert.equal(submitThree.state.tasks.find(task => task.id === 'task-3').status, 'reviewing')
    await readUntilEvent(reader, 'task')

    const returnThree = await fetchJson(baseUrl, '/api/tasks/task-3/review', {
      method: 'POST',
      body: JSON.stringify({ verdict: 'returned' }),
    })
    assert.equal(returnThree.state.tasks.find(task => task.id === 'task-3').status, 'returned')
    assert.equal(returnThree.state.reviews.filter(review => review.verdict === 'returned').length, 1)
    await readUntilEvent(reader, 'task')

    const resubmitThree = await fetchJson(baseUrl, '/api/tasks/task-3/resubmit', { method: 'POST' })
    assert.equal(resubmitThree.state.tasks.find(task => task.id === 'task-3').status, 'in_progress')
    await readUntilEvent(reader, 'task')

    const finalSubmit = await fetchJson(baseUrl, '/api/tasks/task-3/submit', { method: 'POST' })
    await readUntilEvent(reader, 'task')
    const finalApprove = await fetchJson(baseUrl, '/api/tasks/task-3/review', {
      method: 'POST',
      body: JSON.stringify({ verdict: 'approved' }),
    })
    assert.equal(finalApprove.progress, 100)
    assert.equal(finalApprove.state.project.status, 'ready_for_closeout')
    await readUntilEvent(reader, 'task')

    const resetResult = await fetchJson(baseUrl, '/api/reset', { method: 'POST' })
    assert.equal(resetResult.progress, 33)
    await readUntilEvent(reader, 'reset')

    eventsAbort.abort()
    await reader.cancel().catch(() => {})

    console.log(`[open-source:smoke] server smoke ok at ${baseUrl}`)
  } finally {
    if (eventsAbort) eventsAbort.abort()
    await close(server)
  }
}

main().catch(err => {
  console.error(`[open-source:smoke] ${err.stack || err.message}`)
  process.exitCode = 1
})
