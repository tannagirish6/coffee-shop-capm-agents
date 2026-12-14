// ---------------------------------------------------------------------------
// AI FEATURES: this small file is ALL the AI code in the project!
// ---------------------------------------------------------------------------
// We take the normal ShopService and add AI capabilities with annotations.
// The plugins @cap-js/mcp and @cap-js/agents (see package.json) do the rest.

using { ShopService } from './shop-service';


// 0) KEEP THE NORMAL ODATA API
//    Careful: once a service has a protocol annotation like @mcp or @agent,
//    CAP serves ONLY the protocols you list. So we list @odata explicitly.
//    Endpoint: http://localhost:4004/odata/v4/shop/Coffees
annotate ShopService with @odata;


// 1) MCP SERVER  (plugin: @cap-js/mcp)
//    Exposes ShopService to AI clients like Claude Code or MCP Inspector.
//    Endpoint: http://localhost:4004/mcp/shop
//    The clients get 3 generic tools:
//      describe -> learn which entities, elements and actions exist
//      query    -> read data with a CQL query, e.g. SELECT from Coffees
//      call     -> run an action, e.g. placeOrder
annotate ShopService with @mcp;


// 2) AI AGENT  (plugin: @cap-js/agents)
//    Turns ShopService into a chat agent that talks the A2A protocol.
//    Endpoint: http://localhost:4004/a2a/shop
//    Chat UI:  http://localhost:4004/a2a/shop/preview/
//    The agent uses the same describe/query/call tools as above, and an
//    LLM decides which tool to use. Configure the LLM in package.json.
annotate ShopService with @agent;


// 3) HUMAN IN THE LOOP  (Node.js only)
//    Before the agent runs placeOrder, it pauses and asks YOU to approve.
//    Without this, the agent could order coffee on its own.
annotate ShopService.placeOrder with @agent.hitl;
