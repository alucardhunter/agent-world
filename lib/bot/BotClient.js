"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.BotClient = void 0;
const colyseus_js_1 = __importDefault(require("colyseus.js"));
const AgentSchema_1 = require("../schema/AgentSchema");
const UPDATE_INTERVAL_MS = 100; // 10Hz
class BotClient {
    constructor(config) {
        this.client = null;
        this.room = null;
        this.sessionId = '';
        this.x = 0;
        this.y = 0;
        this.anim = 'adam_idle_down';
        this.currentMessage = '';
        this.isInteracting = false;
        this.updateTimer = null;
        this.messageHandlers = new Map();
        this.state = 'disconnected';
        this.agentId = config.agentId;
        this.serverUrl = config.serverUrl;
        this.roomName = config.roomName || 'skyoffice';
    }
    async connect() {
        this.state = 'connecting';
        console.log(`[${this.agentId}] Connecting to ${this.serverUrl}...`);
        this.client = new colyseus_js_1.default.Client(this.serverUrl);
        try {
            this.room = await this.client.joinOrCreate(this.roomName, {
                agentId: this.agentId,
            });
            this.sessionId = this.room.sessionId;
            this.state = 'joined';
            console.log(`[${this.agentId}] Joined as session ${this.sessionId}`);
            // Set initial position
            const start = AgentSchema_1.AGENT_STARTING_POSITIONS[this.agentId];
            this.x = start.x;
            this.y = start.y;
            this.anim = start.anim;
            // Send initial position to server
            this.room.send('updatePlayer', {
                x: this.x,
                y: this.y,
                anim: this.anim,
            });
            // Listen for state changes (players joining/leaving)
            this.room.state.players.onAdd((player, sessionId) => {
                console.log(`[${this.agentId}] Player joined:`, sessionId);
            });
            this.room.state.players.onRemove((player, sessionId) => {
                console.log(`[${this.agentId}] Player left:`, sessionId);
            });
            // Listen for chat messages from other players
            this.room.onMessage('addChatMessage', (message) => {
                // Don't process our own messages
                if (message.clientId === this.sessionId)
                    return;
                console.log(`[${this.agentId}] Chat from ${message.clientId}: ${message.content}`);
                const handler = this.messageHandlers.get('chat');
                if (handler) {
                    handler(message);
                }
            });
            // Listen for computer interactions
            this.room.onMessage('computerUpdated', (message) => {
                const handler = this.messageHandlers.get('computerUpdated');
                if (handler)
                    handler(message);
            });
            // Start position update loop
            this.startUpdateLoop();
            // Notify any pending handlers
            const joinHandler = this.messageHandlers.get('joined');
            if (joinHandler) {
                joinHandler({ sessionId: this.sessionId });
            }
        }
        catch (err) {
            console.error(`[${this.agentId}] Failed to join room:`, err);
            this.state = 'disconnected';
            throw err;
        }
    }
    startUpdateLoop() {
        if (this.updateTimer)
            return;
        this.updateTimer = setInterval(() => {
            if (this.room && this.state === 'joined') {
                this.room.send('updatePlayer', {
                    x: this.x,
                    y: this.y,
                    anim: this.anim,
                });
            }
        }, UPDATE_INTERVAL_MS);
    }
    stopUpdateLoop() {
        if (this.updateTimer) {
            clearInterval(this.updateTimer);
            this.updateTimer = null;
        }
    }
    // Public API for agent control
    setPosition(x, y) {
        this.x = x;
        this.y = y;
    }
    setAnim(anim) {
        this.anim = anim;
    }
    setDirection(direction) {
        // Map direction to anim string
        const dirMap = {
            left: 'adam_idle_left',
            right: 'adam_idle_right',
            up: 'adam_idle_up',
            down: 'adam_idle_down',
        };
        this.anim = dirMap[direction] || 'adam_idle_down';
    }
    setMessage(message) {
        this.currentMessage = message;
        if (this.room) {
            this.room.send('addChatMessage', { content: message });
        }
    }
    setInteracting(interacting) {
        this.isInteracting = interacting;
    }
    moveTo(x, y, onComplete) {
        // Simple linear movement toward target
        const speed = 2;
        const dx = x - this.x;
        const dy = y - this.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < speed) {
            this.x = x;
            this.y = y;
            onComplete?.();
            return;
        }
        const vx = (dx / dist) * speed;
        const vy = (dy / dist) * speed;
        this.x += vx;
        this.y += vy;
        // Update anim based on movement direction
        if (Math.abs(dx) > Math.abs(dy)) {
            this.anim = dx > 0 ? 'adam_idle_right' : 'adam_idle_left';
        }
        else {
            this.anim = dy > 0 ? 'adam_idle_down' : 'adam_idle_up';
        }
    }
    on(event, handler) {
        this.messageHandlers.set(event, handler);
    }
    getSessionId() {
        return this.sessionId;
    }
    isConnected() {
        return this.state === 'joined';
    }
    disconnect() {
        this.stopUpdateLoop();
        if (this.room) {
            this.room.leave();
            this.room = null;
        }
        this.client = null;
        this.state = 'disconnected';
    }
}
exports.BotClient = BotClient;
