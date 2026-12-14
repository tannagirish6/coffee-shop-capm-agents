// ---------------------------------------------------------------------------
// DOMAIN MODEL: what data our coffee shop has (the database tables)
// ---------------------------------------------------------------------------
// Tip: comments with /** ... */ are "doc comments". CAP keeps them in the model,
// so the AI agent and MCP clients can READ them. Use them to explain your data.
// Normal // comments (like this one) are only for humans reading the code.
// (package.json sets cdsc.propagateDocComments, so these doc comments are
//  also copied into the service entities that project on these entities.)

namespace coffeeshop;

using { cuid, managed } from '@sap/cds/common';

/** A coffee on our menu. */
entity Coffees {
  key ID          : Integer;
      name        : String(100);
      description : String(500);
      /** Price of one cup, in EUR */
      price       : Decimal(5, 2);
      /** How many cups we can still sell today */
      stock       : Integer;
}

/** An order of one or more cups of one coffee. */
entity Orders : cuid, managed {  // cuid = UUID key 'ID', managed = createdAt/createdBy/...
  coffee   : Association to Coffees;
  quantity : Integer;
  /** Total price of the order, in EUR */
  total    : Decimal(7, 2);
}
