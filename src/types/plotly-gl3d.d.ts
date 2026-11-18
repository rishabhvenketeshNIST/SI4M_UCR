// plotly.js-gl3d-dist-min ships only a minified JS bundle, no types — but it
// has the same runtime shape as the main "plotly.js" package (which does
// ship types), so re-export those against this module specifier.
declare module "plotly.js-gl3d-dist-min" {
  import * as Plotly from "plotly.js";
  export = Plotly;
}
