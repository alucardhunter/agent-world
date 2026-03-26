import { Schema, type } from '@colyseus/schema'

export enum AgentId {
  LEO = 'leo',
  SAGE = 'sage',
  IRIS = 'iris',
  SCOUT = 'scout',
}

export class AgentState extends Schema {
  @type('string') agentId: AgentId = AgentId.LEO
  @type('string') sessionId: string = ''
  @type('number') x: number = 0
  @type('number') y: number = 0
  @type('string') anim: string = 'adam_idle_down' // aligned with Player schema
  @type('boolean') isBot: boolean = true
  @type('boolean') isInteracting: boolean = false
  @type('string') currentMessage: string = ''
  @type('number') lastActivity: number = 0
}

// Starting positions for agent avatars (v1)
export const AGENT_STARTING_POSITIONS: Record<AgentId, { x: number; y: number; anim: string }> = {
  [AgentId.LEO]: { x: 640, y: 480, anim: 'adam_idle_down' },
  [AgentId.SAGE]: { x: 800, y: 480, anim: 'adam_idle_down' },
  [AgentId.IRIS]: { x: 720, y: 560, anim: 'adam_idle_down' },
  [AgentId.SCOUT]: { x: 880, y: 440, anim: 'adam_idle_down' },
}
