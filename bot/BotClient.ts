import { Client, Room } from 'colyseus.js'
import { AgentId, AGENT_STARTING_POSITIONS } from '../schema/AgentSchema'

// Message types matching the Colyseus server (Message enum values)
// ADD_CHAT_MESSAGE = 10, SEND_ROOM_DATA = 11, UPDATE_PLAYER = 0
const Message = {
  UPDATE_PLAYER: 0,
  ADD_CHAT_MESSAGE: 10,
  SEND_ROOM_DATA: 11,
} as const

export interface BotConfig {
  agentId: AgentId
  serverUrl: string
  roomName?: string
}

const UPDATE_INTERVAL_MS = 100 // 10Hz

export class BotClient {
  private client: Client | null = null
  private room: Room | null = null
  private agentId: AgentId
  private serverUrl: string
  private roomName: string
  private sessionId: string = ''
  private x: number = 0
  private y: number = 0
  private anim: string = 'adam_idle_down'
  private currentMessage: string = ''
  private isInteracting: boolean = false
  private updateTimer: NodeJS.Timeout | null = null
  private messageHandlers: Map<string, (payload: any) => void> = new Map()
  private state: 'disconnected' | 'connecting' | 'joined' | 'connected' = 'disconnected'

  constructor(config: BotConfig) {
    this.agentId = config.agentId
    this.serverUrl = config.serverUrl
    this.roomName = config.roomName || 'skyoffice'
  }

  async connect(): Promise<void> {
    this.state = 'connecting'
    console.log(`[${this.agentId}] Connecting to ${this.serverUrl}...`)

    this.client = new Client(this.serverUrl)

    try {
      this.room = await this.client.joinOrCreate(this.roomName, {
        agentId: this.agentId,
      })

      this.sessionId = this.room.sessionId
      this.state = 'joined'

      console.log(`[${this.agentId}] Joined as session ${this.sessionId}`)

      // Set initial position
      const start = AGENT_STARTING_POSITIONS[this.agentId]
      this.x = start.x
      this.y = start.y
      this.anim = start.anim

      // Send initial position to server
      this.room.send(Message.UPDATE_PLAYER, {
        x: this.x,
        y: this.y,
        anim: this.anim,
      })

      // Note: state.players and state.agents are plain JS objects on the bot client side
      // (MapSchema methods like onAdd/onRemove are not available after deserialization).
      // For bot purposes, we only care about incoming chat messages.

      // Listen for chat messages from other players
      this.room.onMessage(Message.ADD_CHAT_MESSAGE, (message: { clientId: string; content: string }) => {
        // Don't process our own messages
        if (message.clientId === this.sessionId) return

        console.log(`[${this.agentId}] Chat from ${message.clientId}: ${message.content}`)

        const handler = this.messageHandlers.get('chat')
        if (handler) {
          handler(message)
        }
      })

      // Listen for computer interactions
      this.room.onMessage('computerUpdated', (message: any) => {
        const handler = this.messageHandlers.get('computerUpdated')
        if (handler) handler(message)
      })

      // Listen for room data (type 11)
      this.room.onMessage(Message.SEND_ROOM_DATA, (message: any) => {
        const handler = this.messageHandlers.get('roomData')
        if (handler) handler(message)
      })

      // Start position update loop
      this.startUpdateLoop()

      // Notify any pending handlers
      const joinHandler = this.messageHandlers.get('joined')
      if (joinHandler) {
        joinHandler({ sessionId: this.sessionId })
      }

    } catch (err) {
      console.error(`[${this.agentId}] Failed to join room:`, err)
      this.state = 'disconnected'
      throw err
    }
  }

  private startUpdateLoop() {
    if (this.updateTimer) return

    this.updateTimer = setInterval(() => {
      if (this.room && this.state === 'joined') {
        this.room.send(Message.UPDATE_PLAYER, {
          x: this.x,
          y: this.y,
          anim: this.anim,
        })
      }
    }, UPDATE_INTERVAL_MS)
  }

  private stopUpdateLoop() {
    if (this.updateTimer) {
      clearInterval(this.updateTimer)
      this.updateTimer = null
    }
  }

  // Public API for agent control

  setPosition(x: number, y: number) {
    this.x = x
    this.y = y
  }

  getPosition(): { x: number; y: number } {
    return { x: this.x, y: this.y }
  }

  setAnim(anim: string) {
    this.anim = anim
  }

  setDirection(direction: 'left' | 'right' | 'up' | 'down') {
    // Map direction to anim string
    const dirMap: Record<string, string> = {
      left: 'adam_idle_left',
      right: 'adam_idle_right',
      up: 'adam_idle_up',
      down: 'adam_idle_down',
    }
    this.anim = dirMap[direction] || 'adam_idle_down'
  }

  setMessage(message: string) {
    this.currentMessage = message
    if (this.room) {
      this.room.send(Message.ADD_CHAT_MESSAGE, { content: message })
    }
  }

  setInteracting(interacting: boolean) {
    this.isInteracting = interacting
  }

  moveTo(x: number, y: number, onComplete?: () => void) {
    // Simple linear movement toward target
    const speed = 2
    const dx = x - this.x
    const dy = y - this.y
    const dist = Math.sqrt(dx * dx + dy * dy)

    if (dist < speed) {
      this.x = x
      this.y = y
      onComplete?.()
      return
    }

    const vx = (dx / dist) * speed
    const vy = (dy / dist) * speed
    this.x += vx
    this.y += vy

    // Update anim based on movement direction
    if (Math.abs(dx) > Math.abs(dy)) {
      this.anim = dx > 0 ? 'adam_idle_right' : 'adam_idle_left'
    } else {
      this.anim = dy > 0 ? 'adam_idle_down' : 'adam_idle_up'
    }
  }

  on(event: string, handler: (payload: any) => void) {
    this.messageHandlers.set(event, handler)
  }

  getSessionId(): string {
    return this.sessionId
  }

  isConnected(): boolean {
    return this.state === 'joined'
  }

  disconnect() {
    this.stopUpdateLoop()
    if (this.room) {
      this.room.leave()
      this.room = null
    }
    this.client = null
    this.state = 'disconnected'
  }
}
