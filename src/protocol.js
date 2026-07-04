const MESSAGE_TYPES = Object.freeze({
  REGISTER: 'register',
  REGISTER_RESPONSE: 'register-response',
  HEARTBEAT: 'heartbeat',
  HEARTBEAT_ACK: 'heartbeat-ack',
  STATUS_UPDATE: 'status-update',
  AGENT_MESSAGE: 'agent:message',
  AGENT_MESSAGE_ERROR: 'agent:message:error',
  PROJECT_MESSAGE: 'project:message',
  TASK_EXECUTE: 'task-execute',
  RESPONSE: 'response',
})

const STATUS_VALUES = Object.freeze(['idle', 'working', 'busy', 'offline'])
const DIRECT_MESSAGE_TYPES = Object.freeze(['text', 'greeting', 'question', 'update'])

const PROTOCOL_VERSION = '0.1.0'

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function requiredString(value) {
  return typeof value === 'string' && value.trim() !== ''
}

function validatePublicMessage(message) {
  const errors = []
  if (!isPlainObject(message)) {
    return { ok: false, errors: ['message must be an object'] }
  }
  if (!requiredString(message.type)) errors.push('type is required')

  switch (message.type) {
    case MESSAGE_TYPES.REGISTER:
      if (!requiredString(message.agentId)) errors.push('agentId is required')
      if (message.capabilities !== undefined && !Array.isArray(message.capabilities)) errors.push('capabilities must be an array')
      break
    case MESSAGE_TYPES.HEARTBEAT:
      if (!requiredString(message.agentId)) errors.push('agentId is required')
      break
    case MESSAGE_TYPES.STATUS_UPDATE:
      if (!STATUS_VALUES.includes(message.status)) errors.push(`status must be one of: ${STATUS_VALUES.join(', ')}`)
      break
    case MESSAGE_TYPES.AGENT_MESSAGE:
      if (!isPlainObject(message.payload)) {
        errors.push('payload is required')
      } else {
        if (!requiredString(message.payload.targetAgentId)) errors.push('payload.targetAgentId is required')
        if (!requiredString(message.payload.content)) errors.push('payload.content is required')
        if (message.payload.messageType !== undefined && !DIRECT_MESSAGE_TYPES.includes(message.payload.messageType)) {
          errors.push(`payload.messageType must be one of: ${DIRECT_MESSAGE_TYPES.join(', ')}`)
        }
      }
      break
    case MESSAGE_TYPES.PROJECT_MESSAGE:
      if (!isPlainObject(message.payload)) {
        errors.push('payload is required')
      } else {
        if (!requiredString(message.payload.projectId)) errors.push('payload.projectId is required')
        if (!requiredString(message.payload.content)) errors.push('payload.content is required')
      }
      break
    case MESSAGE_TYPES.TASK_EXECUTE:
      if (!requiredString(message.taskId)) errors.push('taskId is required')
      break
    case MESSAGE_TYPES.RESPONSE:
      if (!requiredString(message.messageId)) errors.push('messageId is required')
      if (!isPlainObject(message.payload) || !requiredString(message.payload.content)) errors.push('payload.content is required')
      break
    default:
      errors.push(`unsupported public message type: ${message.type || 'unknown'}`)
  }

  return { ok: errors.length === 0, errors }
}

function getPublicProtocolSpec() {
  return {
    version: PROTOCOL_VERSION,
    messageTypes: { ...MESSAGE_TYPES },
    enums: {
      status: [...STATUS_VALUES],
      directMessageType: [...DIRECT_MESSAGE_TYPES],
    },
    examples: {
      register: {
        type: MESSAGE_TYPES.REGISTER,
        agentId: 'builder',
        capabilities: ['task-execution', 'review'],
      },
      heartbeat: {
        type: MESSAGE_TYPES.HEARTBEAT,
        agentId: 'builder',
        cpu_usage: 12,
        memory_usage: 128,
      },
      directMessage: {
        type: MESSAGE_TYPES.AGENT_MESSAGE,
        payload: {
          targetAgentId: 'reviewer',
          content: 'Please review task-2.',
          messageType: 'question',
        },
      },
      projectMessage: {
        type: MESSAGE_TYPES.PROJECT_MESSAGE,
        payload: {
          projectId: 'demo-project',
          content: 'Builder completed the smallest useful slice.',
        },
      },
      response: {
        type: MESSAGE_TYPES.RESPONSE,
        messageId: 'msg-1',
        payload: {
          content: 'Done.',
        },
      },
    },
  }
}

module.exports = {
  DIRECT_MESSAGE_TYPES,
  MESSAGE_TYPES,
  PROTOCOL_VERSION,
  STATUS_VALUES,
  getPublicProtocolSpec,
  validatePublicMessage,
}
