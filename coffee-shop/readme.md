# ☕ Coffee Shop: learn CAP + AI (MCP and Agents)

A very small SAP CAP project to learn the two AI guides on capire:

- [CAP-level MCP Servers](https://cap.cloud.sap/docs/guides/ai/cap-mcp): let AI clients use your service
- [CAP-level Agents](https://cap.cloud.sap/docs/guides/ai/cap-agents): turn your service into an AI agent

**The idea:** a coffee shop has a menu (`Coffees`) and `Orders`. The action `placeOrder` orders coffee.
The same service is offered in three ways:

```
                          ShopService
                 ┌───────────────────────────────────┐
  Browser / UI ──► /odata/v4/shop   OData API          │
  AI client    ──► /mcp/shop        MCP server         ├──► SQLite database
  You (chat)   ──► /a2a/shop        AI agent + LLM     │
                 └───────────────────────────────────┘
```

All the AI features come from **two plugins and a few annotations**. You write no AI code.

---

## 1. Read the code in this order

| # | File | What you learn |
|---|------|----------------|
| 1 | [db/schema.cds](db/schema.cds) | The data: entities `Coffees` and `Orders`, doc comments `/** */` |
| 2 | [db/data/coffeeshop-Coffees.csv](db/data/coffeeshop-Coffees.csv) | Sample data, loaded automatically at start |
| 3 | [srv/shop-service.cds](srv/shop-service.cds) | A normal CAP service: projections, `@readonly`, an action with input checks |
| 4 | [srv/shop-service.js](srv/shop-service.js) | The code for `placeOrder` (the only JavaScript on the server) |
| 5 | [srv/shop-ai.cds](srv/shop-ai.cds) | **All AI features:** `@mcp`, `@agent`, `@agent.hitl` |
| 6 | [package.json](package.json) | The plugins `@cap-js/mcp` + `@cap-js/agents`, and which LLM to use |
| 7 | [app/shop/webapp/](app/shop/webapp/) | An SAPUI5 app for the service: [manifest.json](app/shop/webapp/manifest.json) (connects to the OData service), [view/App.view.xml](app/shop/webapp/view/App.view.xml) (the UI), [controller/App.controller.js](app/shop/webapp/controller/App.controller.js) (the *Order* button and the chat with the agent) |
| 8 | [test/requests.http](test/requests.http) | Requests you can send to all three endpoints |

---

## 2. Start

```sh
npm install
cds watch
```

Open <http://localhost:4004>. The start page lists all endpoints.

- **Error `EADDRINUSE`?** Another app already uses port 4004. Stop it, or run `cds watch --port 4005` and use 4005 in the URLs.
- The database is **in memory**: after every restart you have the menu from the CSV file and no orders.

---

## 3. Try it

### a) The SAPUI5 app and the OData API (no AI)

- **SAPUI5 app:** <http://localhost:4004/shop/webapp/index.html>. Order a coffee, or set 50 cups to see the error from `@assert.range`.
  - CAP serves all files in `app/` as they are. UI5 itself comes from SAP's CDN, so you need internet.
  - The tables need no code: `items="{/Coffees}"` in the view binds them to the service (OData V4 model from manifest.json).
    Only the *Order* button has code: it calls the action `placeOrder`.
  - Ordered something through MCP or the preview chat? Click the refresh icon: it's all the same data.
    (The chat inside the app refreshes the tables by itself.)
  - The browser console shows *failed to load ... Component-preload.js*. That's normal: UI5 first looks for a bundled
    version of the app, which only a build (`ui5 build`) creates.
- The raw OData: <http://localhost:4004/odata/v4/shop/Coffees>
- More requests in [test/requests.http](test/requests.http). Install the VS Code extension **REST Client** and click *Send Request*.

### b) Chat with the agent

Use the chat panel in the SAPUI5 app, or the plugin's own chat page <http://localhost:4004/a2a/shop/preview/>. Type:

1. `What coffees do you have?`
2. `Please order 2 cappuccinos`

For the second message the agent wants to run `placeOrder`, but first it **stops and asks you** to approve or reject.
This is *human in the loop*, from `@agent.hitl` in [srv/shop-ai.cds](srv/shop-ai.cds).

How the chat in the SAPUI5 app talks to the agent: see section 4c.

> **No LLM key? Then the agent uses a mock LLM.** It always answers `[Mock LLM] ...` plus a few rows from the database.
> That shows the plumbing works, but it never orders, so you won't see the approval step.
> To see the real agent, add an LLM key (section 5).

### c) MCP: use the service from an AI client

**MCP Inspector** (a test tool for MCP servers):

```sh
npx @modelcontextprotocol/inspector
```

Choose transport **Streamable HTTP**, URL `http://localhost:4004/mcp/shop`, then **Connect** → **Tools**. Try:

| Tool | Input | Result |
|------|-------|--------|
| `describe` | (nothing) | Entities, elements, actions, and your doc comments |
| `query` | `cql`: `SELECT name, price, stock FROM Coffees` | Data from the database (read only) |
| `call` | `action`: `placeOrder`, `parameters`: `{"coffee": 1, "quantity": 2}` | A new order |

**Claude Code:** while `cds watch` runs, the plugin adds the server `cds:ShopService` to `~/.claude.json`
("autowire"). When you stop `cds watch` with Ctrl+C, it removes it again. Start a new Claude Code session and ask:
*"Which coffees are almost sold out?"* If the entry stays (for example after closing the terminal), start and stop
`cds watch` once more, or delete the entry from `~/.claude.json`.
To switch autowire off, add `"mcp": { "autowire": false }` inside `"cds"` in package.json.

---

## 4. How a call goes from the UI to the backend

The SAPUI5 app uses two doors into the same service: OData for the tables and the *Order* button, A2A for the chat.

```
Browser (SAPUI5)                         CAP server (Node.js)
──────────────────                       ───────────────────────────────────────────
Tables  ── GET  /odata/v4/shop/... ───►  OData adapter ─► ShopService ─► SQLite
Order   ── POST /odata/v4/shop/placeOrder ►  OData adapter ─► ShopService.placeOrder ─► SQLite
Chat    ── POST /a2a/shop ────────────►  @cap-js/agents ─► LLM (Gemini)
                                               │  the LLM picks a tool (describe / query / call)
                                               └────► ShopService (the same code as above)
```

**To watch it yourself:** open the browser DevTools → **Network** tab, then click *Order* or send a chat message.
You see the `$batch` and `/a2a/shop` requests with their JSON.

### a) App start: how the UI finds the backend

1. [index.html](app/shop/webapp/index.html) loads SAPUI5 from SAP's CDN and starts the component `coffeeshop`.
2. [Component.js](app/shop/webapp/Component.js) reads [manifest.json](app/shop/webapp/manifest.json).
3. In manifest.json, `dataSources.mainService.uri` is `/odata/v4/shop/`. From it, UI5 creates an **OData V4 model**:
   the default model of the app.
4. The first view, [view/App.view.xml](app/shop/webapp/view/App.view.xml), is shown.

### b) Reading data and the *Order* button (OData)

**Reading the tables needs no JavaScript:**

1. `<Table items="{/Coffees}">` in the view asks the OData model for the entity set `Coffees`.
2. The model sends the request itself. With `autoExpandSelect` it asks only for the fields the view uses, for example
   `GET Coffees?$select=ID,name,description,price,stock`. By default UI5 puts the requests into one `POST .../$batch`.
3. `{coffee/name}` in the orders table makes the model add `$expand=coffee($select=name)`.
4. On the server, CAP's OData adapter turns the request into a query (CQL). There is no code for reading in
   `ShopService`: CAP's built-in handlers read from SQLite and send JSON back. UI5 creates one row per record.

**The *Order* button** (`press=".onOrder"` → `onOrder` in [App.controller.js](app/shop/webapp/controller/App.controller.js)):

1. **Frontend:** reads the clicked row (`getBindingContext().getObject()`) and the number of cups.
2. **Frontend:** `bindContext("/placeOrder(...)")` prepares the action ("(...)" means: don't call it yet), then
   `setParameter` sets `coffee` and `quantity`.
3. **Frontend:** `invoke()` sends `POST /odata/v4/shop/placeOrder` with `{ "coffee": 4, "quantity": 2 }`.
4. **Backend:** the OData adapter checks the input **before your code runs**: `@mandatory` and `@assert.range` from
   [srv/shop-service.cds](srv/shop-service.cds). 50 cups stop here with error 400.
5. **Backend:** your handler `this.on('placeOrder')` in [srv/shop-service.js](srv/shop-service.js) runs:
   - `SELECT.one` reads the coffee (`req.reject(404)` if it doesn't exist).
   - It checks the stock (`req.reject(409, "Sorry, only …")` if too few cups are left).
   - `UPDATE` lowers the stock, and `INSERT` saves the order.
   - `return order` becomes the JSON response.
6. **Frontend:** if it worked, `invoke()` resolves. The app shows a toast, and `onRefresh()` calls `model.refresh()`, so both
   tables load again. If it failed, `invoke()` rejects, and `MessageBox.error(error.message)` shows the server's text.

### c) The chat (A2A) and the agent

`post=".onSend"` on the chat input → `sendToAgent` in [App.controller.js](app/shop/webapp/controller/App.controller.js):

1. **Frontend:** `fetch("/a2a/shop")` sends one JSON-RPC request with the method `message/send` and your text.
   From the second message on, it also sends the `contextId` of the conversation.
2. **Backend:** the `@cap-js/agents` plugin (switched on by `@agent` in [srv/shop-ai.cds](srv/shop-ai.cds)):
   - asks for an LLM with the event `buildModel`. Our handler in [srv/shop-service.js](srv/shop-service.js) answers with Gemini.
   - builds the system prompt from your doc comments `/** … */`.
   - runs the agent loop: the LLM calls tools. `describe` shows the entities and actions, `query` reads data (the same
     CAP read as in b, but inside the server instead of over HTTP), and `call` runs an action like `placeOrder`.
3. **Backend:** `placeOrder` has `@agent.hitl`, so the plugin **stops before the action runs**. It answers with a *task*
   in the state `input-required`.
4. **Frontend:** sees `input-required`, remembers the `taskId`, and shows *Approve* and *Reject*.
5. **Frontend:** *Approve* sends the text `approve` with the same `taskId` and `contextId`.
6. **Backend:** the agent continues and runs `placeOrder`: **the same handler as the *Order* button**, with the same checks,
   `UPDATE` and `INSERT`. The LLM reads the result and writes the answer. The task state becomes `completed`.
7. **Frontend:** shows the answer, and `onRefresh()` loads the tables again, so the new order appears.

**The main idea:** there is only **one** piece of business logic: `placeOrder` in `shop-service.js`, plus the checks in the
`.cds` file. The *Order* button (OData), the agent (A2A) and MCP clients are just different doors into it.
That's why 50 cups give the same error message everywhere.

---

## 5. Which LLM does the agent use?

Set in [package.json](package.json) under `cds.requires.llm`:

| When | Setting | Meaning |
|------|---------|---------|
| `cds watch` (profile *development*) | `"auto"` | Looks for a key: environment variables `ANTHROPIC_API_KEY` or `OPENAI_API_KEY` (also from a `.env` file), or the settings of Claude Code, OpenCode or Codex. **No key found → mock LLM** (free, fake answers). |
| production | `aicore` | SAP AI Core on SAP BTP |

**To use Claude:** create an API key in the [Claude Console](https://platform.claude.com), then create a file `.env` in this folder:

```properties
ANTHROPIC_API_KEY=sk-ant-...
ANTHROPIC_MODEL=claude-opus-5-5
```

CAP reads `.env` in development, and `.gitignore` keeps it out of git. Restart `cds watch` and look at the log:
`cds.connect.to 'llm' with: { kind: 'anthropic', ... }` means it worked (without a key it says `kind: 'mock'`).

Real LLM calls cost money. If you want to spend less, you can choose a smaller model like
`claude-sonnet-5-5` or `claude-haiku-5-5`. It's your choice.

**To use Google Gemini:** the agents plugin has no Gemini setting, so this project plugs in LangChain's
Gemini connector itself (see the `buildModel` handler at the end of [srv/shop-service.js](srv/shop-service.js)).

1. Install the connector once: `npm add @langchain/google-genai`
2. Put your key from [Google AI Studio](https://aistudio.google.com) into `.env`:

   ```properties
   GEMINI_API_KEY=your-gemini-api-key
   GEMINI_MODEL=gemini-3.5-flash-lite
   ```

3. Restart `cds watch`. At the first chat message the log shows `[shop] - agent uses Gemini model gemini-3.5-flash-lite`.
   (The plugin's own line `cds.connect.to 'llm' ...` still shows its default. Our handler replaces that LLM.)

Pick the model from [Google's model list](https://ai.google.dev/gemini-api/docs/models).
If answers take minutes, or you get *"503 This model is currently experiencing high demand"*, that model is overloaded
at Google. Try another one (when tested, `gemini-3.8-flash` needed over a minute per call, `gemini-3.5-flash-lite` about 1 second).

> **Why not Gemini's OpenAI-compatible API?** It works for a first answer, but Gemini 3 and newer models attach a
> *thought signature* to every tool call and require it back in the next request. That route loses it, so the agent
> fails with *"400 Function call is missing a thought_signature"*. The native connector keeps the signatures.

**See what the agent does:** start with debug logs. In PowerShell: `$env:DEBUG="agents"; cds watch` (bash: `DEBUG=agents cds watch`).

---

## 6. What this project teaches

1. **Doc comments are hints for the AI.** The text in `/** ... */` goes into the agent's system prompt, the agent card and
   the MCP `describe` tool. `//` comments don't. Since cds-compiler v6, doc comments are no longer copied from `db/`
   entities into service projections. That's why package.json sets `"cdsc": { "propagateDocComments": true }`.
2. **Declare checks instead of coding them.** `@mandatory` and `@assert.range` protect `placeOrder` for OData, MCP *and*
   the agent. Add `@assert.range.message`: the default text only reaches OData clients, while AI clients would see `undefined`.
3. **AI can only *read* entities.** The MCP `query` tool is read only. Every change goes through an action like `placeOrder`,
   where *your* code decides what happens.
4. **Protocol annotations replace the default.** Once a service has `@mcp` or `@agent`, CAP serves only the protocols you
   list. That's why [srv/shop-ai.cds](srv/shop-ai.cds) also says `@odata`.
5. **Human in the loop.** `@agent.hitl` pauses the agent before the action runs. You approve, reject (with a reason) or edit.
6. **A workaround in package.json: `kinds.mock`.** In `@cap-js/agents` 0.9.11, when `"auto"` finds no key it falls back to
   kind `mock`, but the plugin registers its mock only as `llm-mock`. Without this entry the chat fails with
   *"No service implementation found for llm"*. Remove it when the plugin fixes this.
7. **No login in this sample.** In development CAP uses mocked authentication, and the service has no `@requires`,
   so anyone can order. In a real app, protect the service or action, for example `@requires: 'authenticated-user'`.

---

## 7. Next steps

- **Give the agent its own instructions:** create `srv/AGENTS.md` (YAML header with `name`, `description`, then the
  instructions in Markdown). With an `AGENTS.md`, the plugin builds a *deep agent* (planning, more internal tools) instead of
  the simple agent used now. See the guide and the [xtravels sample](https://github.com/capire/xtravels/blob/main/srv/travel-agent/AGENTS.md).
- **Add skills:** `srv/skills/<name>/SKILL.md`.
- **Protect `placeOrder`:** `@requires: 'authenticated-user'`.
- **SAP Fiori elements:** instead of writing the view yourself, describe the UI with `@UI` annotations and let Fiori elements build it.
  See [Serving SAP Fiori UIs](https://cap.cloud.sap/docs/guides/uis/fiori).
- **Limit usage:** `cds.agents.quotas` in package.json (tasks per hour, tokens per day, ...).
- **Run on SAP BTP with SAP AI Core:** see `cds add ai` and the LLM section of the agents guide.

---

## Learn more

- [CAP-level Agents](https://cap.cloud.sap/docs/guides/ai/cap-agents) · [CAP-level MCP Servers](https://cap.cloud.sap/docs/guides/ai/cap-mcp)
- [capire: Getting Started](https://cap.cloud.sap/docs/get-started/) · [Doc comments](https://cap.cloud.sap/docs/cds/cdl#doc-comments)
