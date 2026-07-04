const http = require('http')
const fs = require('fs')
const path = require('path')
const {
  buildCloseoutReport,
  createInitialState,
  getProgress,
  postMessage,
  resubmitTask,
  reviewTask,
  submitTask,
} = require('./core')
const { getPublicProtocolSpec, validatePublicMessage, MESSAGE_TYPES } = require('./protocol')
const { getTaskStateMachineSpec } = require('./task-state-machine')

const PORT = Number(process.env.PORT || 4318)
const PUBLIC_DIR = path.join(__dirname, '..', 'public')

let state = createInitialState()
const eventClients = new Set()

function getStatePayload() {
  return {
    ...state,
    progress: getProgress(state.tasks),
    closeoutReport: buildCloseoutReport(state),
  }
}

function formatSseEvent(event, payload) {
  return [
    `event: ${event}`,
    `data: ${JSON.stringify(payload)}`,
    '',
    '',
  ].join('\n')
}

function broadcastEvent(event, payload) {
  const chunk = formatSseEvent(event, payload)
  for (const client of eventClients) {
    client.write(chunk)
  }
}

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  })
  res.end(JSON.stringify(payload, null, 2))
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let body = ''
    req.on('data', chunk => {
      body += chunk
      if (body.length > 1024 * 1024) {
        req.destroy(new Error('request body too large'))
      }
    })
    req.on('end', () => {
      if (!body.trim()) return resolve({})
      try {
        resolve(JSON.parse(body))
      } catch (err) {
        reject(new Error(`invalid json: ${err.message}`))
      }
    })
    req.on('error', reject)
  })
}

function applyProtocolMessage(body) {
  const result = validatePublicMessage(body)
  if (!result.ok) {
    throw new Error(result.errors.join('; '))
  }
  if (body.type === MESSAGE_TYPES.PROJECT_MESSAGE) {
    return {
      from: body.payload.fromAgentId || 'user',
      content: body.payload.content,
      channel: 'project',
    }
  }
  if (body.type === MESSAGE_TYPES.AGENT_MESSAGE) {
    return {
      from: body.payload.fromAgentId || body.payload.targetAgentId || 'agent',
      content: body.payload.content,
      channel: 'project',
    }
  }
  throw new Error(`unsupported runtime message type: ${body.type}`)
}

function serveStatic(req, res) {
  const urlPath = req.url === '/' ? '/index.html' : req.url
  const normalized = path.normalize(decodeURIComponent(urlPath)).replace(/^(\.\.[/\\])+/, '')
  const filePath = path.join(PUBLIC_DIR, normalized)
  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403)
    return res.end('Forbidden')
  }
  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(404)
      return res.end('Not found')
    }
    const contentType = filePath.endsWith('.html') ? 'text/html; charset=utf-8' : 'text/plain; charset=utf-8'
    res.writeHead(200, { 'Content-Type': contentType })
    res.end(content)
  })
}

async function handleApi(req, res) {
  try {
    if (req.method === 'GET' && req.url === '/api/health') {
      return sendJson(res, 200, { ok: true, name: 'orchclaw-lite' })
    }
    if (req.method === 'GET' && req.url === '/api/state') {
      return sendJson(res, 200, getStatePayload())
    }
    if (req.method === 'GET' && req.url === '/api/events') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
      })
      eventClients.add(res)
      res.write(formatSseEvent('snapshot', getStatePayload()))
      req.on('close', () => {
        eventClients.delete(res)
      })
      return
    }
    if (req.method === 'GET' && req.url === '/api/protocol') {
      return sendJson(res, 200, getPublicProtocolSpec())
    }
    if (req.method === 'GET' && req.url === '/api/task-state-machine') {
      return sendJson(res, 200, getTaskStateMachineSpec())
    }
    if (req.method === 'POST' && req.url === '/api/messages') {
      const body = await readJson(req)
      const input = body.type ? applyProtocolMessage(body) : body
      state = postMessage(state, input)
      broadcastEvent('message', getStatePayload())
      return sendJson(res, 201, { state, progress: getProgress(state.tasks) })
    }
    const submitMatch = req.url.match(/^\/api\/tasks\/([^/]+)\/submit$/)
    if (req.method === 'POST' && submitMatch) {
      state = submitTask(state, decodeURIComponent(submitMatch[1]))
      broadcastEvent('task', getStatePayload())
      return sendJson(res, 200, { state, progress: getProgress(state.tasks) })
    }
    const reviewMatch = req.url.match(/^\/api\/tasks\/([^/]+)\/review$/)
    if (req.method === 'POST' && reviewMatch) {
      const body = await readJson(req)
      state = reviewTask(state, decodeURIComponent(reviewMatch[1]), body.verdict)
      broadcastEvent('task', getStatePayload())
      return sendJson(res, 200, { state, progress: getProgress(state.tasks) })
    }
    const resubmitMatch = req.url.match(/^\/api\/tasks\/([^/]+)\/resubmit$/)
    if (req.method === 'POST' && resubmitMatch) {
      state = resubmitTask(state, decodeURIComponent(resubmitMatch[1]))
      broadcastEvent('task', getStatePayload())
      return sendJson(res, 200, { state, progress: getProgress(state.tasks) })
    }
    if (req.method === 'POST' && req.url === '/api/reset') {
      state = createInitialState()
      broadcastEvent('reset', getStatePayload())
      return sendJson(res, 200, { state, progress: getProgress(state.tasks) })
    }
    return sendJson(res, 404, { error: 'not found' })
  } catch (err) {
    return sendJson(res, 400, { error: err.message })
  }
}

function createServer() {
  return http.createServer((req, res) => {
    if (req.url.startsWith('/api/')) {
      handleApi(req, res)
      return
    }
    serveStatic(req, res)
  })
}

if (require.main === module) {
  createServer().listen(PORT, () => {
    console.log(`OrchClaw Lite demo running at http://localhost:${PORT}`)
  })
}

module.exports = { createServer, formatSseEvent }
