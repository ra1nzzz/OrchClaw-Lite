const {
  PROJECT_STATUS,
  TASK_STATUS,
  getProgress,
  getProjectStatusForTasks,
  promoteNextPendingTask,
  transitionTask,
} = require('./task-state-machine')

const DEFAULT_AGENTS = [
  { id: 'leader', name: 'Leader', role: 'coordinator', status: 'online' },
  { id: 'builder', name: 'Builder', role: 'implementer', status: 'online' },
  { id: 'reviewer', name: 'Reviewer', role: 'quality', status: 'online' },
]

const TASK_SCRIPTS = Object.freeze({
  'task-2': {
    submitSummary: 'Delivered the smallest useful slice: HTTP API, SSE events, and task lifecycle.',
    review: {
      quality: 'Implementation is deterministic and covered by tests.',
      efficiency: 'Zero external dependencies; single-process demo.',
      reusability: 'Core functions are pure and portable to full OrchClaw.',
    },
  },
  'task-3': {
    submitSummary: 'Submitted review workflow with Quality, Efficiency, and Reusability dimensions.',
    review: {
      quality: 'Review card structure matches Core triple-review semantics.',
      efficiency: 'Single-click approve/return keeps demo under 15 minutes.',
      reusability: 'Review dimensions schema aligns with OrchClaw Core review-manager.',
    },
  },
})

function buildAgentIntroMessages(now) {
  return [
    { from: 'leader', content: 'I own scope breakdown and acceptance.', kind: 'intro' },
    { from: 'builder', content: 'I own implementation and submission.', kind: 'intro' },
    { from: 'reviewer', content: 'I review Quality, Efficiency, and Reusability.', kind: 'intro' },
    {
      from: 'leader',
      content: 'Tasks: 1) Define goal [done] 2) Implement slice [active] 3) Review dimensions [pending]',
      kind: 'breakdown',
    },
  ].map((item, index) => ({
    id: `msg-intro-${now}-${index + 1}`,
    from: item.from,
    channel: 'project',
    content: item.content,
    kind: item.kind,
    createdAt: now + index,
  }))
}

function createInitialState(now = Date.now()) {
  return {
    project: {
      id: 'demo-project',
      name: 'OrchClaw Lite Demo',
      status: PROJECT_STATUS.ACTIVE,
      createdAt: now,
    },
    agents: DEFAULT_AGENTS.map(agent => ({ ...agent })),
    tasks: [
      {
        id: 'task-1',
        title: 'Define project goal',
        assignee: 'leader',
        status: TASK_STATUS.COMPLETED,
        updatedAt: now,
      },
      {
        id: 'task-2',
        title: 'Implement smallest useful slice',
        assignee: 'builder',
        status: TASK_STATUS.IN_PROGRESS,
        updatedAt: now,
      },
      {
        id: 'task-3',
        title: 'Review quality, efficiency, and reuse',
        assignee: 'reviewer',
        status: TASK_STATUS.PENDING,
        updatedAt: now,
      },
    ],
    messages: buildAgentIntroMessages(now),
    reviews: [],
  }
}

function cloneState(state) {
  return JSON.parse(JSON.stringify(state))
}

function appendMessage(state, input, now = Date.now()) {
  const next = cloneState(state)
  next.messages.push({
    id: input.id || `msg-${now}-${next.messages.length + 1}`,
    from: input.from,
    channel: input.channel || 'project',
    content: input.content,
    kind: input.kind || 'text',
    review: input.review || null,
    taskId: input.taskId || null,
    createdAt: now,
  })
  return next
}

function postMessage(state, input = {}, now = Date.now()) {
  const content = String(input.content || '').trim()
  if (!content) {
    throw new Error('message content is required')
  }
  const from = String(input.from || 'user').trim() || 'user'
  return appendMessage(state, {
    from,
    channel: String(input.channel || 'project'),
    content,
    kind: 'text',
  }, now)
}

function getTaskScript(taskId) {
  return TASK_SCRIPTS[taskId] || {
    submitSummary: 'Submitted work for review.',
    review: {
      quality: 'Output meets the stated acceptance criteria.',
      efficiency: 'Work completed within the expected demo window.',
      reusability: 'Artifacts can be reused in the full OrchClaw Core flow.',
    },
  }
}

function submitTask(state, taskId, now = Date.now()) {
  let next = cloneState(state)
  const task = next.tasks.find(item => item.id === taskId)
  if (!task) throw new Error(`task not found: ${taskId}`)
  if (task.status !== TASK_STATUS.IN_PROGRESS) {
    throw new Error(`cannot submit task from status: ${task.status}`)
  }

  const script = getTaskScript(taskId)
  next.tasks = transitionTask(next.tasks, taskId, TASK_STATUS.SUBMITTED, now)
  next = appendMessage(next, {
    from: task.assignee,
    content: script.submitSummary,
    kind: 'submission',
    taskId,
  }, now)
  next.tasks = transitionTask(next.tasks, taskId, TASK_STATUS.REVIEWING, now + 1)
  next = appendMessage(next, {
    from: 'reviewer',
    content: 'Review started. Choose Approve or Return.',
    kind: 'review-start',
    taskId,
  }, now + 2)
  next.project.status = getProjectStatusForTasks(next.tasks)
  return next
}

function reviewTask(state, taskId, verdict, now = Date.now()) {
  const normalizedVerdict = String(verdict || '').trim().toLowerCase()
  if (!['approved', 'returned'].includes(normalizedVerdict)) {
    throw new Error('verdict must be approved or returned')
  }

  let next = cloneState(state)
  const task = next.tasks.find(item => item.id === taskId)
  if (!task) throw new Error(`task not found: ${taskId}`)
  if (task.status !== TASK_STATUS.REVIEWING) {
    throw new Error(`cannot review task from status: ${task.status}`)
  }

  const script = getTaskScript(taskId)
  const reviewRecord = {
    taskId,
    verdict: normalizedVerdict,
    dimensions: { ...script.review },
    createdAt: now,
  }
  next.reviews.push(reviewRecord)

  if (normalizedVerdict === 'returned') {
    next.tasks = transitionTask(next.tasks, taskId, TASK_STATUS.RETURNED, now)
    next = appendMessage(next, {
      from: 'reviewer',
      content: 'Returned for revision.',
      kind: 'review',
      taskId,
      review: {
        verdict: 'returned',
        dimensions: reviewRecord.dimensions,
      },
    }, now + 1)
    next = appendMessage(next, {
      from: 'leader',
      content: 'Please revise and resubmit.',
      kind: 'status',
      taskId,
    }, now + 2)
  } else {
    next.tasks = transitionTask(next.tasks, taskId, TASK_STATUS.COMPLETED, now)
    next = appendMessage(next, {
      from: 'reviewer',
      content: 'Approved.',
      kind: 'review',
      taskId,
      review: {
        verdict: 'approved',
        dimensions: reviewRecord.dimensions,
      },
    }, now + 1)
    next = appendMessage(next, {
      from: 'leader',
      content: 'Accepted. Moving to the next task.',
      kind: 'status',
      taskId,
    }, now + 2)
    next.tasks = promoteNextPendingTask(next.tasks, now + 3)
  }

  next.project.status = getProjectStatusForTasks(next.tasks)
  return next
}

function resubmitTask(state, taskId, now = Date.now()) {
  let next = cloneState(state)
  const task = next.tasks.find(item => item.id === taskId)
  if (!task) throw new Error(`task not found: ${taskId}`)
  if (task.status !== TASK_STATUS.RETURNED) {
    throw new Error(`cannot resubmit task from status: ${task.status}`)
  }

  next.tasks = transitionTask(next.tasks, taskId, TASK_STATUS.IN_PROGRESS, now)
  next = appendMessage(next, {
    from: task.assignee,
    content: 'Revision complete. Resubmitting for review.',
    kind: 'resubmit',
    taskId,
  }, now + 1)
  next.project.status = getProjectStatusForTasks(next.tasks)
  return next
}

function buildReusableExperience(state) {
  const completedTasks = state.tasks.filter(task => task.status === TASK_STATUS.COMPLETED)
  const returnCount = state.reviews.filter(review => review.verdict === 'returned').length
  const lines = []
  if (completedTasks.length > 0) {
    lines.push('- Task lifecycle transitions are deterministic and testable in pure functions.')
  }
  if (returnCount > 0) {
    lines.push('- Review return paths should stay visible in closeout reports and project memory.')
  }
  lines.push('- Triple-review dimensions (Quality, Efficiency, Reusability) map directly to OrchClaw Core.')
  return lines.slice(0, 3)
}

function buildCloseoutReport(state) {
  const progress = getProgress(state.tasks)
  const taskLines = state.tasks.map(task => {
    const mark = task.status === TASK_STATUS.COMPLETED ? 'x' : ' '
    return `- [${mark}] ${task.title} (${task.assignee}, ${task.status})`
  })
  const returnCount = state.reviews.filter(review => review.verdict === 'returned').length
  const reviewLines = state.reviews.length === 0
    ? ['- No reviews recorded yet.']
    : state.reviews.map(review => {
      const dims = review.dimensions || {}
      return `- ${review.taskId}: ${review.verdict} · Quality: ${dims.quality || '-'} · Efficiency: ${dims.efficiency || '-'} · Reusability: ${dims.reusability || '-'}`
    })

  return [
    '# Demo Closeout Report',
    '',
    `Project: ${state.project.name}`,
    `Status: ${state.project.status}`,
    `Progress: ${progress}%`,
    '',
    '## Tasks',
    ...taskLines,
    '',
    '## Review Summary',
    `- Total reviews: ${state.reviews.length}`,
    `- Return count: ${returnCount}`,
    ...reviewLines,
    '',
    '## Reusable Experience',
    ...buildReusableExperience(state),
  ].join('\n')
}

module.exports = {
  DEFAULT_AGENTS,
  TASK_SCRIPTS,
  buildCloseoutReport,
  createInitialState,
  getProgress,
  postMessage,
  resubmitTask,
  reviewTask,
  submitTask,
}
