/**
 * Nexus Bot Client Entry Point
 *
 * Connects a bot avatar to the Colyseus server and bridges
 * communication with OpenClaw agent sessions.
 * 
 * Features:
 * - AI patrol movement based on activity
 * - Chat interaction with memory
 * - Autonomous behavior
 */

import { BotClient } from './BotClient'
import { AgentId } from '../schema/AgentSchema'
import { NexusLLM } from './NexusLLM'

const SERVER_URL = process.env.SERVER_URL || 'ws://localhost:2567'
const ROOM_NAME = process.env.ROOM_NAME || 'skyoffice'

// Patrol zones for each agent (office coordinates)
const PATROL_ZONES: Record<AgentId, { x: number; y: number; radius: number }[]> = {
  [AgentId.LEO]: [
    { x: 640, y: 480, radius: 100 },   // Near his desk
    { x: 700, y: 550, radius: 80 },    // Kitchen area
    { x: 600, y: 400, radius: 60 },    // Whiteboard
  ],
  [AgentId.SAGE]: [
    { x: 800, y: 480, radius: 80 },    // Near his desk
    { x: 850, y: 550, radius: 100 },   // Reading corner
    { x: 750, y: 400, radius: 60 },    // Whiteboard
  ],
  [AgentId.IRIS]: [
    { x: 720, y: 560, radius: 80 },   // Near her desk
    { x: 680, y: 620, radius: 100 },   // Kitchen area
    { x: 800, y: 500, radius: 60 },    // Central area
  ],
  [AgentId.SCOUT]: [
    { x: 880, y: 440, radius: 80 },    // Near his desk
    { x: 920, y: 520, radius: 100 },   // Exploration zone
    { x: 780, y: 480, radius: 60 },    // Central area
  ],
}

// Activity thresholds
const IDLE_THRESHOLD_MS = 30000      // Start patrol after 30s idle
const CHAT_RESPONSE_PAUSE_MS = 5000   // Pause patrol for 5s after chat
const PATROL_MOVE_INTERVAL_MS = 3000 // Move to next waypoint every 3s
const PATROL_SPEED = 0.5              // Movement speed (pixels per frame)

// Known bot session IDs - used to filter out bot-to-bot chat noise
// Bots discover each other by tracking which sessions send chat messages
// within the first few seconds after joining (rapid messages = likely bot)
const knownBotSessions: Set<string> = new Set()
const BOT_DETECTION_WINDOW_MS = 5000  // If a session sends 3+ messages in 5s, it's likely a bot
const BOT_MESSAGE_THRESHOLD = 3

// Track message frequency per session for bot detection
const recentMessages: Map<string, number[]> = new Map()

// Track our own session to filter self
let mySessionId = ''

async function main() {
  const agentIdArg = process.argv[2]?.toLowerCase()

  if (!agentIdArg || !Object.values(AgentId).includes(agentIdArg as AgentId)) {
    console.error(`Usage: npx ts-node BotProcess.ts <agent-id>`)
    console.error(`Valid agents: ${Object.values(AgentId).join(', ')}`)
    process.exit(1)
  }

  const agentId = agentIdArg as AgentId
  console.log(`Starting ${agentId} bot client...`)

  const bot = new BotClient({
    agentId,
    serverUrl: SERVER_URL,
    roomName: ROOM_NAME,
  })

  // Initialize LLM bridge
  const llm = new NexusLLM(agentId)

  // Patrol state
  let lastActivityTime = Date.now()
  let isChatting = false
  let patrolTarget: { x: number; y: number } | null = null
  let patrolZoneIndex = 0
  let lastPatrolMove = Date.now()

  // Get patrol zones for this agent
  const zones = PATROL_ZONES[agentId] || PATROL_ZONES[AgentId.LEO]

  // Handle incoming chat messages
  bot.on('chat', async (message: { clientId: string; content: string }) => {
    const senderId = message.clientId

    // Ignore messages from self
    if (senderId === mySessionId) {
      return
    }

    // Track message frequency for bot detection
    const now = Date.now()
    const timestamps = recentMessages.get(senderId) || []
    timestamps.push(now)
    // Keep only messages in the detection window
    recentMessages.set(senderId, timestamps.filter(t => now - t < BOT_DETECTION_WINDOW_MS))

    // Check if this sender might be a bot (rapid messages)
    const msgCount = recentMessages.get(senderId)?.length || 0
    if (msgCount >= BOT_MESSAGE_THRESHOLD && !knownBotSessions.has(senderId)) {
      knownBotSessions.add(senderId)
      console.log(`[${agentId}] Detected bot: ${senderId} (${msgCount} messages in ${BOT_DETECTION_WINDOW_MS}ms)`)
    }

    // Ignore messages from other known bots
    if (knownBotSessions.has(senderId)) {
      return
    }

    console.log(`[${agentId}] Chat from ${senderId}: "${message.content}"`)

    lastActivityTime = Date.now()
    isChatting = true

    // Show "thinking" state
    bot.setMessage(`Thinking...`)

    try {
      // Get LLM response with memory context
      const response = await llm.chat(message.content)
      console.log(`[${agentId}] Response: "${response}"`)
      bot.setMessage(response)
    } catch (err) {
      console.error(`[${agentId}] LLM error:`, err)
      bot.setMessage("I'm having trouble thinking right now. Try again in a moment!")
    }

    // Pause patrol after responding
    setTimeout(() => {
      isChatting = false
      lastActivityTime = Date.now()
    }, CHAT_RESPONSE_PAUSE_MS)
  })

  // Handle room data (join confirmation)
  bot.on('roomData', (data: any) => {
    console.log(`[${agentId}] Joined room: ${data.name}`)
  })

  // Handle computer updates
  bot.on('computerUpdated', (data: any) => {
    console.log(`[${agentId}] Computer updated:`, data)
  })

  try {
    await bot.connect()

    if (bot.isConnected()) {
      // Store our own session ID for filtering
      mySessionId = bot.getSessionId()
      console.log(`[${agentId}] Bot is active in the world! Session: ${mySessionId}`)

      // Set initial presence message
      bot.setMessage(`👋 Hello! I'm ${agentId.toUpperCase()}. How can I help?`)

      // Patrol loop - runs every 100ms
      setInterval(() => {
        if (!bot.isConnected()) return
        if (isChatting) return

        const now = Date.now()
        const idleTime = now - lastActivityTime

        // Only patrol if idle for a while
        if (idleTime > IDLE_THRESHOLD_MS) {
          // Check if we should move to next patrol point
          if (now - lastPatrolMove > PATROL_MOVE_INTERVAL_MS) {
            // Pick a random zone
            const zone = zones[patrolZoneIndex % zones.length]
            patrolTarget = {
              x: zone.x + (Math.random() - 0.5) * zone.radius * 2,
              y: zone.y + (Math.random() - 0.5) * zone.radius * 2,
            }
            patrolZoneIndex++
            lastPatrolMove = now
          }

          // Move toward patrol target
          if (patrolTarget) {
            const currentX = bot.getPosition?.()?.x || 0
            const currentY = bot.getPosition?.()?.y || 0

            const dx = patrolTarget.x - currentX
            const dy = patrolTarget.y - currentY
            const dist = Math.sqrt(dx * dx + dy * dy)

            if (dist > 10) {
              // Move toward target
              const moveX = currentX + (dx / dist) * PATROL_SPEED * 10
              const moveY = currentY + (dy / dist) * PATROL_SPEED * 10
              bot.setPosition?.(moveX, moveY)

              // Set animation based on direction
              if (Math.abs(dx) > Math.abs(dy)) {
                bot.setAnim?.(dx > 0 ? 'adam_run_right' : 'adam_run_left')
              } else {
                bot.setAnim?.(dy > 0 ? 'adam_run_down' : 'adam_run_up')
              }
            } else {
              // Reached target, set idle
              patrolTarget = null
              bot.setAnim?.('adam_idle_down')
            }
          }
        }
      }, 100)

      // Reset activity timestamp on any bot action
      bot.on('roomData', () => { lastActivityTime = Date.now() })
    } else {
      console.error(`[${agentId}] Failed to join room`)
      process.exit(1)
    }

  } catch (err) {
    console.error(`[${agentId}] Failed to connect:`, err)
    process.exit(1)
  }

  // Keep process alive
  process.on('SIGINT', () => {
    console.log(`\n[${agentId}] Shutting down...`)
    bot.disconnect()
    process.exit(0)
  })
}

main()
