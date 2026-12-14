// The app itself. It has no code: everything is set in manifest.json
// (the OData service, the model that talks to it, and the first view to show).
sap.ui.define(["sap/ui/core/UIComponent"], (UIComponent) => {
  "use strict";

  return UIComponent.extend("coffeeshop.Component", {
    metadata: {
      manifest: "json",
      interfaces: ["sap.ui.core.IAsyncContentCreation"]
    }
  });
});
