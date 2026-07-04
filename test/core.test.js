const test = require('node:test')
const assert = require('node:assert/strict')
const {
  buildCloseoutReport,
  createInitialState,
  getProgress,
  postMessage,
  resubmitTask,
  reviewTask,
  submitTask,
} = require('../src/core')
const {
  MESSAGE_TYPES,
  getPublicProtocolSpec,
  validatePublicMessage,
} = require('../src/protocol')
const {
  TASK_STATUS,
  canTransitionTask,
  getProjectStatusForTasks,
  getTaskStateMachineSpec,
  transitionTask,
} = require('../src/task-state-machine')
const { createServer, formatSseEvent } = require('../src/server')

test('initial demo state has agents, tasks, intros, and progress', () => {
  const state = createInitialState(1000)

  assert.equal(state.project.id, 'demo-project')
  assert.equal(state.agents.length, 3)
  assert.equal(state.tasks.length, 3)
  assert.equal(getProgress(state.tasks), 33)
  assert.equal(state.messages.length, 4)
  assert.match(state.messages[0].content, /breakdown and acceptance/)
  assert.match(state.messages[2].content, /Quality, Efficiency, and Reusability/)
})

test('postMessage appends a sanitized project message', () => {
  const state = createInitialState(1000)
  const next = postMessage(state, { from: 'leader', content: '  align scope  ' }, 2000)

  assert.equal(state.messages.length, 4)
  assert.equal(next.messages.length, 5)
  assert.equal(next.messages[4].content, 'align scope')
  assert.equal(next.messages[4].from, 'leader')
})

test('submitTask moves in_progress to reviewing and adds builder/reviewer messages', () => {
  let state = createInitialState(1000)
  const before = state.messages.length

  state = submitTask(state, 'task-2', 2000)
  assert.equal(state.tasks.find(task => task.id === 'task-2').status, TASK_STATUS.REVIEWING)
  assert.equal(state.messages.length, before + 2)
  assert.match(state.messages[state.messages.length - 2].content, /Delivered the smallest useful slice/)
  assert.match(state.messages[state.messages.length - 1].content, /Review started/)
})

test('reviewTask approves and promotes next pending task', () => {
  let state = createInitialState(1000)
  state = submitTask(state, 'task-2', 2000)
  state = reviewTask(state, 'task-2', 'approved', 3000)

  assert.equal(state.tasks.find(task => task.id === 'task-2').status, TASK_STATUS.COMPLETED)
  assert.equal(state.tasks.find(task => task.id === 'task-3').status, TASK_STATUS.IN_PROGRESS)
  assert.equal(state.reviews.length, 1)
  assert.equal(state.reviews[0].verdict, 'approved')
})

test('reviewTask can return and resubmit before approval', () => {
  let state = createInitialState(1000)
  state = submitTask(state, 'task-2', 2000)
  state = reviewTask(state, 'task-2', 'approved', 3000)
  state = submitTask(state, 'task-3', 4000)
  state = reviewTask(state, 'task-3', 'returned', 5000)
  assert.equal(state.tasks.find(task => task.id === 'task-3').status, TASK_STATUS.RETURNED)

  state = resubmitTask(state, 'task-3', 6000)
  assert.equal(state.tasks.find(task => task.id === 'task-3').status, TASK_STATUS.IN_PROGRESS)

  state = submitTask(state, 'task-3', 7000)
  state = reviewTask(state, 'task-3', 'approved', 8000)
  assert.equal(getProgress(state.tasks), 100)
  assert.equal(state.project.status, 'ready_for_closeout')
  assert.equal(state.reviews.filter(review => review.verdict === 'returned').length, 1)
})

test('public task state machine defines the lite demo lifecycle', () => {
  const spec = getTaskStateMachineSpec()

  assert.equal(spec.scope, 'minimal-open-source-demo')
  assert.deepEqual(spec.transitions.pending, ['in_progress'])
  assert.deepEqual(spec.transitions.in_progress, ['submitted'])
  assert.deepEqual(spec.transitions.reviewing, ['completed', 'returned'])
  assert.equal(canTransitionTask(TASK_STATUS.PENDING, TASK_STATUS.COMPLETED), false)
  assert.equal(canTransitionTask(TASK_STATUS.REVIEWING, TASK_STATUS.RETURNED), true)
})

test('transitionTask rejects unsupported transitions', () => {
  assert.throws(
    () => transitionTask([{ id: 't1', status: TASK_STATUS.PENDING }], 't1', TASK_STATUS.COMPLETED),
    /cannot transition task/
  )
  assert.throws(
    () => submitTask(createInitialState(1000), 'task-3', 2000),
    /cannot submit task from status: pending/
  )
  assert.throws(
    () => reviewTask(createInitialState(1000), 'task-2', 'approved', 2000),
    /cannot review task from status/
  )
})

test('buildCloseoutReport reflects reviews and reusable experience', () => {
  let state = createInitialState(1000)
  const initialReport = buildCloseoutReport(state)
  assert.match(initialReport, /Return count: 0/)
  assert.match(initialReport, /Reusable Experience/)

  state = submitTask(state, 'task-2', 2000)
  state = reviewTask(state, 'task-2', 'approved', 3000)
  const updatedReport = buildCloseoutReport(state)
  assert.notEqual(initialReport, updatedReport)
  assert.match(updatedReport, /Total reviews: 1/)
})

test('public protocol exposes stable minimal message types', () => {
  const spec = getPublicProtocolSpec()

  assert.equal(spec.version, '0.1.0')
  assert.equal(spec.messageTypes.AGENT_MESSAGE, 'agent:message')
  assert.equal(spec.messageTypes.PROJECT_MESSAGE, 'project:message')
  assert.equal(spec.examples.directMessage.type, MESSAGE_TYPES.AGENT_MESSAGE)
})

test('public protocol validates supported agent messages', () => {
  assert.deepEqual(validatePublicMessage({
    type: 'register',
    agentId: 'builder',
    capabilities: ['task-execution'],
  }), { ok: true, errors: [] })

  assert.deepEqual(validatePublicMessage({
    type: 'project:message',
    payload: {
      projectId: 'demo-project',
      content: 'Status update',
    },
  }), { ok: true, errors: [] })
})

test('public protocol rejects malformed or private message shapes', () => {
  assert.equal(validatePublicMessage({ type: 'agent:message', payload: {} }).ok, false)
  assert.equal(validatePublicMessage({ type: 'memory:submit', payload: { content: 'private' } }).ok, false)
})

test('SSE event formatting is deterministic and parseable', () => {
  const event = formatSseEvent('message', { ok: true, content: 'hello' })
  assert.equal(event, 'event: message\ndata: {"ok":true,"content":"hello"}\n\n')
})

test('createServer boots and exposes lite health name', async () => {
  const server = createServer()
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  const { port } = server.address()
  const res = await fetch(`http://127.0.0.1:${port}/api/health`)
  const payload = await res.json()
  assert.equal(payload.name, 'orchclaw-lite')
  await new Promise(resolve => server.close(resolve))
})
