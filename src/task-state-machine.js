const TASK_STATUS = Object.freeze({
  PENDING: 'pending',
  IN_PROGRESS: 'in_progress',
  SUBMITTED: 'submitted',
  REVIEWING: 'reviewing',
  COMPLETED: 'completed',
  RETURNED: 'returned',
})

const PROJECT_STATUS = Object.freeze({
  ACTIVE: 'active',
  READY_FOR_CLOSEOUT: 'ready_for_closeout',
})

const TASK_TRANSITIONS = Object.freeze({
  [TASK_STATUS.PENDING]: Object.freeze([TASK_STATUS.IN_PROGRESS]),
  [TASK_STATUS.IN_PROGRESS]: Object.freeze([TASK_STATUS.SUBMITTED]),
  [TASK_STATUS.SUBMITTED]: Object.freeze([TASK_STATUS.REVIEWING]),
  [TASK_STATUS.REVIEWING]: Object.freeze([TASK_STATUS.COMPLETED, TASK_STATUS.RETURNED]),
  [TASK_STATUS.RETURNED]: Object.freeze([TASK_STATUS.IN_PROGRESS]),
  [TASK_STATUS.COMPLETED]: Object.freeze([]),
})

function canTransitionTask(fromStatus, toStatus) {
  return (TASK_TRANSITIONS[fromStatus] || []).includes(toStatus)
}

function getProgress(tasks) {
  if (!Array.isArray(tasks) || tasks.length === 0) return 0
  const completed = tasks.filter(task => task.status === TASK_STATUS.COMPLETED).length
  return Math.round((completed / tasks.length) * 100)
}

function getProjectStatusForTasks(tasks) {
  return getProgress(tasks) === 100 ? PROJECT_STATUS.READY_FOR_CLOSEOUT : PROJECT_STATUS.ACTIVE
}

function transitionTask(tasks, taskId, toStatus, now = Date.now()) {
  if (!Array.isArray(tasks)) throw new Error('tasks must be an array')
  const nextTasks = tasks.map(task => ({ ...task }))
  const task = nextTasks.find(item => item.id === taskId)
  if (!task) throw new Error(`task not found: ${taskId}`)
  if (!canTransitionTask(task.status, toStatus)) {
    throw new Error(`cannot transition task from ${task.status} to ${toStatus}`)
  }
  task.status = toStatus
  task.updatedAt = now
  return nextTasks
}

function promoteNextPendingTask(tasks, now = Date.now()) {
  const nextTasks = tasks.map(task => ({ ...task }))
  const nextPending = nextTasks.find(item => item.status === TASK_STATUS.PENDING)
  if (nextPending) {
    nextPending.status = TASK_STATUS.IN_PROGRESS
    nextPending.updatedAt = now
  }
  return nextTasks
}

function getTaskStateMachineSpec() {
  return {
    version: '0.1.0',
    scope: 'minimal-open-source-demo',
    statuses: { ...TASK_STATUS },
    projectStatuses: { ...PROJECT_STATUS },
    transitions: Object.fromEntries(
      Object.entries(TASK_TRANSITIONS).map(([from, to]) => [from, [...to]])
    ),
    notes: [
      'Lite demo uses six public task states to show submit, review, and return.',
      'The full OrchClaw engine includes assignment, pause, rejection, and approval states.',
    ],
  }
}

module.exports = {
  PROJECT_STATUS,
  TASK_STATUS,
  TASK_TRANSITIONS,
  canTransitionTask,
  getProgress,
  getProjectStatusForTasks,
  getTaskStateMachineSpec,
  promoteNextPendingTask,
  transitionTask,
}
