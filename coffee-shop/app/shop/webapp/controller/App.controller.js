// The logic of view/App.view.xml: what happens when you press a button.
// (Reading the shop data needs no code here: the data binding in the view does it.)
sap.ui.define([
  "sap/ui/core/mvc/Controller",
  "sap/ui/model/json/JSONModel",
  "sap/m/MessageToast",
  "sap/m/MessageBox"
], (Controller, JSONModel, MessageToast, MessageBox) => {
  "use strict";

  return Controller.extend("coffeeshop.controller.App", {

    onInit() {
      // A local model for the chat. It exists only in the browser, not on the server.
      this.getView().setModel(new JSONModel({ messages: [], busy: false, waitingForApproval: false }), "chat")
    },


    // ==================== 1. The shop (OData service) ====================

    // "Order" button in a row of the menu: call the action placeOrder of the service
    async onOrder(event) {
      const coffee = event.getSource().getBindingContext().getObject()   // the data of this row
      const quantity = this.byId("cups").getValue()

      // A binding to the action. "(...)" means: don't call it yet, first we set the parameters.
      const placeOrder = this.getView().getModel().bindContext("/placeOrder(...)")
      placeOrder.setParameter("coffee", coffee.ID)
      placeOrder.setParameter("quantity", quantity)

      try {
        await placeOrder.invoke()                                // POST /odata/v4/shop/placeOrder
        const order = placeOrder.getBoundContext().getObject()   // the new order, sent back by the server
        MessageToast.show(`Ordered ${quantity} × ${coffee.name} for ${Number(order.total).toFixed(2)} EUR`)
        this.onRefresh()                                         // the stock and the orders have changed
      } catch (error) {
        // The text comes from the server, for example
        //  - from @assert.range in srv/shop-service.cds: "You can order 1 to 10 cups at a time"
        //  - from req.reject() in srv/shop-service.js:   "Sorry, only 5 cups of Iced Coffee left"
        MessageBox.error(error.message)
      }
    },

    // Refresh button: read all data again from the server
    // (for example after you ordered through the AI agent or an MCP client: it's the same data)
    onRefresh() {
      this.getView().getModel().refresh()
    },


    // ==================== 2. Chat with the AI agent (A2A protocol) ====================

    // You posted a message in the chat
    onSend(event) {
      this.sendToAgent(event.getParameter("value"))
    },

    // The agent waits for your approval (@agent.hitl). The answer is simply the text "approve" or "reject".
    onApprove() {
      this.sendToAgent("approve")
    },
    onReject() {
      this.sendToAgent("reject")
    },

    async sendToAgent(text) {
      const chat = this.getView().getModel("chat")
      this.addMessage("You", "ME", text)
      chat.setProperty("/busy", true)
      chat.setProperty("/waitingForApproval", false)

      try {
        // A2A uses JSON-RPC: the method "message/send" sends one chat message to the agent
        const response = await fetch("/a2a/shop", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            jsonrpc: "2.0", id: 1, method: "message/send",
            params: {
              message: {
                kind: "message", role: "user", messageId: crypto.randomUUID(),
                parts: [{ kind: "text", text }],
                contextId: this.contextId,   // our conversation so far: the agent remembers it
                taskId: this.taskId          // only set while the agent waits for approval
              }
            }
          })
        })
        const { result, error } = await response.json()
        if (error) throw new Error(error.message)

        // The agent answers with a "task". Its state says what happened:
        //   "completed"       the agent is done
        //   "input-required"  it stopped before running placeOrder, and waits for approval
        const waiting = result.status?.state === "input-required"
        this.contextId = result.contextId
        this.taskId = waiting ? result.id : undefined
        chat.setProperty("/waitingForApproval", waiting)

        // The text of the answer is in the status message (or else in the first artifact)
        const parts = result.status?.message?.parts ?? result.artifacts?.[0]?.parts ?? []
        this.addMessage("AI agent", "AI", parts.filter((part) => part.kind === "text").map((part) => part.text).join(""))

        this.onRefresh()   // the agent may have placed an order: show the new stock and orders
      } catch (error) {
        this.addMessage("AI agent", "AI", `Error: ${error.message}`)
        chat.setProperty("/waitingForApproval", Boolean(this.taskId))
      } finally {
        chat.setProperty("/busy", false)
      }
    },

    // Adds a message to the chat model. The newest message goes on top.
    addMessage(sender, initials, text) {
      const chat = this.getView().getModel("chat")
      chat.setProperty("/messages", [{ sender, initials, text }, ...chat.getProperty("/messages")])
    },

    // Formatter for the message text (see the view). The agent writes Markdown, but FeedListItem shows
    // simple HTML. So first make < > & plain text (never run text as HTML), then convert basic Markdown.
    toHtml(text) {
      return (text ?? "")
        .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
        .replace(/^[ \t]*[*-][ \t]+/gm, "• ")             // * item    ->  • item
        .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")  // **bold**
        .replace(/\*(\S.*?)\*/g, "<em>$1</em>")            // *italic*
        .replace(/\b_(\S.*?)_\b/g, "<em>$1</em>")          // _italic_
        .replace(/`(.+?)`/g, "<code>$1</code>")            // `code`
        .replace(/\n/g, "<br>")                            // line breaks
    }
  });
});
