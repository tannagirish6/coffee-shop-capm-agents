// ---------------------------------------------------------------------------
// SERVICE IMPLEMENTATION: custom logic for ShopService
// ---------------------------------------------------------------------------
// CAP finds this file automatically because it has the same name as
// shop-service.cds. Reading Coffees/Orders needs no code at all (CAP does it).
// We only write code for things CAP can't guess, like our placeOrder action.

import cds from '@sap/cds'

export default class ShopService extends cds.ApplicationService {
  init() {

    // The database tables from db/schema.cds (namespace 'coffeeshop')
    const { Coffees, Orders } = cds.entities('coffeeshop')

    // Runs whenever someone calls placeOrder: a UI, an API client, or the AI agent.
    // @mandatory and @assert.range in the .cds file have already checked the input.
    this.on('placeOrder', async (req) => {
      const { coffee, quantity } = req.data

      // 1. Find the coffee
      const found = await SELECT.one.from(Coffees, coffee)
      if (!found) return req.reject(404, `There is no coffee with ID ${coffee}`)

      // 2. Check that we have enough cups left
      if (found.stock < quantity)
        return req.reject(409, `Sorry, only ${found.stock} cups of ${found.name} left`)

      // 3. Reduce the stock and save the order
      await UPDATE(Coffees, coffee).with({ stock: found.stock - quantity })

      const order = {
        ID: cds.utils.uuid(),
        coffee_ID: coffee,  // foreign key of the association 'coffee'
        quantity,
        total: found.price * quantity,  // price is a Decimal, read as a string like "2.50"; * turns it into a number
      }
      await INSERT.into(Orders).entries(order)

      // 4. Return the new order to the caller
      return order
    })

    // ---- Optional: use Google Gemini as the agent's LLM (see readme.md) ----
    // The agents plugin asks this service for its LLM by sending the event 'buildModel'.
    // If GEMINI_API_KEY is set (e.g. in .env), we answer with a Gemini model.
    // Otherwise next() lets the plugin choose the LLM as configured in package.json.
    this.on('buildModel', async (req, next) => {
      if (!process.env.GEMINI_API_KEY) return next()
      const { ChatGoogleGenerativeAI } = await import('@langchain/google-genai')
      const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite'
      cds.log('shop').info('agent uses Gemini model', model)
      return new ChatGoogleGenerativeAI({ apiKey: process.env.GEMINI_API_KEY, model })
    })

    return super.init()
  }
}
