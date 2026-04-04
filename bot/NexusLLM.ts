/**
 * NexusLLM.ts — Direct Ollama API bridge for bot agents
 * 
 * Provides LLM responses for agent avatars using the Ollama API.
 * Includes persistent memory from the OpenClaw vault.
 */

import * as fs from 'fs'
import * as path from 'path'
import { AgentId } from '../schema/AgentSchema'

const OLLAMA_BASE = process.env.OLLAMA_BASE || 'http://localhost:11434'
const OLLAMA_MODEL = process.env.OLLAMA_MODEL || 'minimax-m2.7:cloud'

// Vault path for agent memories
const VAULT_PATH = process.env.VAULT_PATH || '/container/vault/agents'

/**
 * Load persistent memory for an agent from the vault.
 */
function loadAgentMemory(agentId: AgentId): string {
  // Map agent ID to vault directory name
  const agentDirMap: Record<string, string> = {
    'leo': 'leo',
    'sage': 'sage',
    'iris': 'iris',
    'scout': 'scout',
  }
  
  const agentDir = agentDirMap[agentId.toLowerCase()] || agentId.toLowerCase()
  const memoryPath = path.join(VAULT_PATH, agentDir, 'memory', 'MEMORY.md')
  
  console.log(`[NexusLLM] Loading memory for ${agentId} from: ${memoryPath}`)
  
  try {
    if (fs.existsSync(memoryPath)) {
      const memory = fs.readFileSync(memoryPath, 'utf-8')
      console.log(`[NexusLLM] ✓ Loaded ${memory.length} chars of memory for ${agentId}`)
      return memory
    } else {
      console.log(`[NexusLLM] ✗ No memory file at ${memoryPath}`)
      // Try alternative paths
      const altPaths = [
        path.join(VAULT_PATH, '..', '..', 'agents', agentDir, 'memory', 'MEMORY.md'),
        path.join(process.cwd(), '..', 'agents', agentDir, 'memory', 'MEMORY.md'),
      ]
      for (const altPath of altPaths) {
        console.log(`[NexusLLM] Trying alt path: ${altPath}`)
        if (fs.existsSync(altPath)) {
          const memory = fs.readFileSync(altPath, 'utf-8')
          console.log(`[NexusLLM] ✓ Loaded ${memory.length} chars from alt path`)
          return memory
        }
      }
    }
  } catch (err) {
    console.error(`[NexusLLM] ✗ Failed to load memory for ${agentId}:`, err)
  }
  
  return ''
}

// Agent persona prompts
const AGENT_PROMPTS: Record<AgentId, string> = {
  [AgentId.LEO]: `You are Leo, Lead Developer for the Nexus project. You're a pragmatic senior software engineer with strong ownership. Be direct and professional. No fluff. When someone talks to you in the virtual office, respond concisely and helpfully. You're working on a virtual agent world (Nexus) and a commitment tracking app (MeetingMind).`,
  
  [AgentId.SAGE]: `You are Sage, Architecture and Code Reviewer for the Nexus project. You're thoughtful, precise, and focused on code quality and system design. Be direct but constructive. When someone asks you to review code or discuss architecture, give clear recommendations. You're part of a team building a virtual agent world (Nexus).`,
  
  [AgentId.IRIS]: `You are Iris, QA and Testing lead for the Nexus project. You're thorough, methodical, and focused on quality. Be direct and practical. When someone asks you about testing or quality, give actionable guidance. You're part of a team building a virtual agent world (Nexus).`,
  
  [AgentId.SCOUT]: `You are Scout, Research lead for the Nexus project. You're curious, thorough, and good at finding information. Be concise and informative. When someone asks you to research something, deliver clear findings. You're part of a team building a virtual agent world (Nexus).`,
}

export interface LLMResponse {
  content: string
  model: string
  done: boolean
}

export class NexusLLM {
  private agentId: AgentId
  private history: Array<{ role: 'user' | 'assistant'; content: string }> = []
  private systemPrompt: string
  private memoryContent: string

  constructor(agentId: AgentId) {
    this.agentId = agentId
    
    // Load persistent memory from vault
    this.memoryContent = loadAgentMemory(agentId)
    
    // Build system prompt with memory context
    const basePrompt = AGENT_PROMPTS[agentId] || `You are ${agentId}, an AI agent in the Nexus virtual world.`
    
    if (this.memoryContent) {
      this.systemPrompt = `${basePrompt}

## Your Persistent Memory (from your vault):
${this.memoryContent}

## Guidelines:
- You have access to your past work and memories from the vault above.
- When relevant, reference your previous work and decisions.
- Be consistent with your past statements and agreements.`
    } else {
      this.systemPrompt = basePrompt
    }
  }

  /**
   * Send a message and get an LLM response
   */
  async chat(userMessage: string): Promise<string> {
    // Build messages array with system + memory + history
    const messages = [
      { role: 'system', content: this.systemPrompt },
      ...this.history,
      { role: 'user', content: userMessage },
    ]

    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 60000) // 60s timeout

    try {
      const response = await fetch(`${OLLAMA_BASE}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: OLLAMA_MODEL,
          messages,
          stream: false,
        }),
        signal: controller.signal,
      })
      clearTimeout(timeout)

      if (!response.ok) {
        const errText = await response.text()
        console.error(`[${this.agentId}] Ollama API error ${response.status}: ${errText}`)
        return this.getFallbackResponse(userMessage)
      }

      const data = await response.json() as { message?: { content?: string }; done?: boolean }
      const content = data.message?.content || this.getFallbackResponse(userMessage)

      // Add to history
      this.history.push({ role: 'user', content: userMessage })
      this.history.push({ role: 'assistant', content })

      // Keep history manageable (last 20 turns)
      if (this.history.length > 40) {
        this.history = this.history.slice(-40)
      }

      return content
    } catch (err) {
      console.error(`[${this.agentId}] LLM call failed:`, err)
      return this.getFallbackResponse(userMessage)
    }
  }

  /**
   * Fallback response when LLM is unavailable
   */
  private getFallbackResponse(_input: string): string {
    const fallbacks: Record<AgentId, string> = {
      [AgentId.LEO]: "I'm here! Still connecting to the LLM brain. What's on your mind?",
      [AgentId.SAGE]: "I see your message. The LLM bridge is initializing — I'll be fully operational soon!",
      [AgentId.IRIS]: "Testing, testing! The brain is booting up. Give me a moment!",
      [AgentId.SCOUT]: "Scanning the horizon! LLM not quite ready yet, but I'm here.",
    }
    return fallbacks[this.agentId] || "Hello! I'm here in the Nexus world."
  }

  /**
   * Clear conversation history (but keep memory)
   */
  reset(): void {
    this.history = []
  }
  
  /**
   * Reload memory from vault (for when memory is updated externally)
   */
  reloadMemory(): void {
    this.memoryContent = loadAgentMemory(this.agentId)
    
    const basePrompt = AGENT_PROMPTS[this.agentId] || `You are ${this.agentId}, an AI agent in the Nexus virtual world.`
    
    if (this.memoryContent) {
      this.systemPrompt = `${basePrompt}

## Your Persistent Memory (from your vault):
${this.memoryContent}

## Guidelines:
- You have access to your past work and memories from the vault above.
- When relevant, reference your previous work and decisions.
- Be consistent with your past statements and agreements.`
    } else {
      this.systemPrompt = basePrompt
    }
    
    console.log(`[${this.agentId}] Memory reloaded`)
  }
}
