"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AGENT_STARTING_POSITIONS = exports.AgentState = exports.AgentId = void 0;
const schema_1 = require("@colyseus/schema");
var AgentId;
(function (AgentId) {
    AgentId["LEO"] = "leo";
    AgentId["SAGE"] = "sage";
    AgentId["IRIS"] = "iris";
    AgentId["SCOUT"] = "scout";
})(AgentId = exports.AgentId || (exports.AgentId = {}));
class AgentState extends schema_1.Schema {
    constructor() {
        super(...arguments);
        this.agentId = AgentId.LEO;
        this.sessionId = '';
        this.x = 0;
        this.y = 0;
        this.anim = 'adam_idle_down'; // aligned with Player schema
        this.isBot = true;
        this.isInteracting = false;
        this.currentMessage = '';
        this.lastActivity = 0;
    }
}
__decorate([
    (0, schema_1.type)('string')
], AgentState.prototype, "agentId", void 0);
__decorate([
    (0, schema_1.type)('string')
], AgentState.prototype, "sessionId", void 0);
__decorate([
    (0, schema_1.type)('number')
], AgentState.prototype, "x", void 0);
__decorate([
    (0, schema_1.type)('number')
], AgentState.prototype, "y", void 0);
__decorate([
    (0, schema_1.type)('string')
], AgentState.prototype, "anim", void 0);
__decorate([
    (0, schema_1.type)('boolean')
], AgentState.prototype, "isBot", void 0);
__decorate([
    (0, schema_1.type)('boolean')
], AgentState.prototype, "isInteracting", void 0);
__decorate([
    (0, schema_1.type)('string')
], AgentState.prototype, "currentMessage", void 0);
__decorate([
    (0, schema_1.type)('number')
], AgentState.prototype, "lastActivity", void 0);
exports.AgentState = AgentState;
// Starting positions for agent avatars (v1)
exports.AGENT_STARTING_POSITIONS = {
    [AgentId.LEO]: { x: 640, y: 480, anim: 'adam_idle_down' },
    [AgentId.SAGE]: { x: 800, y: 480, anim: 'adam_idle_down' },
    [AgentId.IRIS]: { x: 720, y: 560, anim: 'adam_idle_down' },
    [AgentId.SCOUT]: { x: 880, y: 440, anim: 'adam_idle_down' },
};
