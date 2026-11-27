import { type McpActor } from "../mcp.js";
import type { User } from "../../shared/contracts.js";

  export const actor: McpActor = { user: { id: 'nobody' } as User, scopes: ['read'], tokenId: 'test-annotations-token' };

export function fixture2():void {

}
