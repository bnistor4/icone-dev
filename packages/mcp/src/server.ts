// Model Context Protocol over JSON-RPC 2.0, limited to what a tools-only server needs
import { createRequire } from 'node:module'
import { tools } from './tools.js'

const { version } = createRequire(import.meta.url)('../package.json') as { version: string }

const PROTOCOL_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05']

type Id = string | number | null

export interface JsonRpcResponse {
  jsonrpc: '2.0'
  id: Id
  result?: unknown
  error?: { code: number; message: string }
}

const reply = (id: Id, result: unknown): JsonRpcResponse => ({ jsonrpc: '2.0', id, result })

const failure = (id: Id, code: number, message: string): JsonRpcResponse => ({
  jsonrpc: '2.0',
  id,
  error: { code, message },
})

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

function callTool(id: Id, params: Record<string, unknown>): JsonRpcResponse {
  const tool = tools.find((t) => t.name === params.name)
  if (!tool) return failure(id, -32602, `Unknown tool: ${String(params.name)}`)
  try {
    const output = tool.run(isObject(params.arguments) ? params.arguments : {})
    return reply(id, { content: [{ type: 'text', text: JSON.stringify(output, null, 2) }] })
  } catch (error) {
    // Reported as a tool result so that the model can read it and correct itself
    return reply(id, { content: [{ type: 'text', text: (error as Error).message }], isError: true })
  }
}

/** Answers one message; notifications and responses get `undefined` */
export function handleMessage(message: unknown): JsonRpcResponse | undefined {
  if (!isObject(message) || message.jsonrpc !== '2.0') return failure(null, -32600, 'Invalid request')
  const { id, method } = message
  if (typeof method !== 'string' || (typeof id !== 'string' && typeof id !== 'number')) return undefined
  const params = isObject(message.params) ? message.params : {}

  switch (method) {
    case 'initialize': {
      const requested = params.protocolVersion as string
      return reply(id, {
        protocolVersion: PROTOCOL_VERSIONS.includes(requested) ? requested : PROTOCOL_VERSIONS[0],
        capabilities: { tools: {} },
        serverInfo: { name: 'italia-svg', version },
      })
    }
    case 'ping':
      return reply(id, {})
    case 'tools/list':
      return reply(id, {
        tools: tools.map(({ name, description, inputSchema }) => ({
          name,
          description,
          inputSchema,
          annotations: { readOnlyHint: true, openWorldHint: false },
        })),
      })
    case 'tools/call':
      return callTool(id, params)
    default:
      return failure(id, -32601, `Method not found: ${method}`)
  }
}

/** Answers one line of the stdio transport */
export function handleLine(line: string): string | undefined {
  if (!line.trim()) return undefined
  let message: unknown
  try {
    message = JSON.parse(line)
  } catch {
    return JSON.stringify(failure(null, -32700, 'Parse error'))
  }
  // Protocol 2025-03-26 allows batches
  if (Array.isArray(message) && message.length) {
    const responses = message.map(handleMessage).filter((r) => r !== undefined)
    return responses.length ? JSON.stringify(responses) : undefined
  }
  const response = handleMessage(message)
  return response && JSON.stringify(response)
}
