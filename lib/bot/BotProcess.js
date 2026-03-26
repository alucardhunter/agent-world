"use strict";
/**
 * Nexus Bot Client Entry Point
 *
 * Connects a bot avatar to the Colyseus server and bridges
 * communication with OpenClaw agent sessions.
 *
 * Usage:
 *   npx ts-node BotProcess.ts leo
 *   npx ts-node BotProcess.ts sage
 */
Object.defineProperty(exports, "__esModule", { value: true });
const BotClient_1 = require("./BotClient");
const AgentSchema_1 = require("../schema/AgentSchema");
const NexusLLM_1 = require("./NexusLLM");
const SERVER_URL = process.env.SERVER_URL || 'ws://localhost:2567';
const ROOM_NAME = process.env.ROOM_NAME || 'skyoffice';
async function main() {
    const agentIdArg = process.argv[2]?.toLowerCase();
    if (!agentIdArg || !Object.values(AgentSchema_1.AgentId).includes(agentIdArg)) {
        console.error(`Usage: npx ts-node BotProcess.ts <agent-id>`);
        console.error(`Valid agents: ${Object.values(AgentSchema_1.AgentId).join(', ')}`);
        process.exit(1);
    }
    const agentId = agentIdArg;
    console.log(`Starting ${agentId} bot client...`);
    const bot = new BotClient_1.BotClient({
        agentId,
        serverUrl: SERVER_URL,
        roomName: ROOM_NAME,
    });
    // Initialize LLM bridge
    const llm = new NexusLLM_1.NexusLLM(agentId);
    // Handle incoming chat messages (from Filipe or other players)
    bot.on('chat', async (message) => {
        console.log(`[${agentId}] Chat from ${message.clientId}: "${message.content}"`);
        // Show "thinking" state
        bot.setMessage(`Thinking...`);
        try {
            // Get LLM response
            const response = await llm.chat(message.content);
            console.log(`[${agentId}] Response: "${response}"`);
            bot.setMessage(response);
        }
        catch (err) {
            console.error(`[${agentId}] LLM error:`, err);
            bot.setMessage("I'm having trouble thinking right now. Try again in a moment!");
        }
    });
    // Handle computer updates
    bot.on('computerUpdated', (data) => {
        console.log(`[${agentId}] Computer updated:`, data);
    });
    try {
        await bot.connect();
        if (bot.isConnected()) {
            console.log(`[${agentId}] Bot is active in the world! Session: ${bot.getSessionId()}`);
            // Idle animation - gentle bob
            let bobPhase = 0;
            setInterval(() => {
                if (bot.isConnected()) {
                    bobPhase += 0.05;
                    // Subtle idle bob (1 pixel amplitude)
                    // This would need to be handled in the position update
                }
            }, 1000);
            // Set initial presence message
            bot.setMessage(`👋 Hello! I'm ${agentId.toUpperCase()}. How can I help?`);
        }
        else {
            console.error(`[${agentId}] Failed to join room`);
            process.exit(1);
        }
    }
    catch (err) {
        console.error(`[${agentId}] Failed to connect:`, err);
        process.exit(1);
    }
    // Keep process alive
    process.on('SIGINT', () => {
        console.log(`\n[${agentId}] Shutting down...`);
        bot.disconnect();
        process.exit(0);
    });
}
main();
