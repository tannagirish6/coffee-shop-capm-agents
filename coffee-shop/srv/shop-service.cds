// ---------------------------------------------------------------------------
// SERVICE: what we offer to the outside world (UIs, APIs, and AI agents)
// ---------------------------------------------------------------------------
// This is a completely normal CAP service. Nothing AI-specific here!
// The AI features are switched on in ./shop-ai.cds with a few annotations.

using { coffeeshop as db } from '../db/schema';

/**
 * Coffee Shop: shows the coffee menu and takes coffee orders.
 * Prices are in EUR. Before placing an order, tell the customer the total price.
 */
service ShopService {

  /** The coffee menu, with the price per cup and the cups left in stock. */
  @readonly entity Coffees as projection on db.Coffees;

  /** All coffee orders placed so far. */
  @readonly entity Orders as projection on db.Orders;

  /** Orders cups of a coffee. Reduces the stock and returns the new order. */
  action placeOrder(

    /** ID of the coffee to order (see Coffees) */
    coffee   : Coffees:ID  @mandatory,

    /** Number of cups to order, from 1 to 10 */
    quantity : Integer     @mandatory
                           @assert.range: [1, 10]
                           @assert.range.message: 'You can order 1 to 10 cups at a time'

  ) returns Orders;

  // @mandatory and @assert.range check the input for us: no code needed!
  // The .message text is also shown to AI clients (MCP and the agent).
}
