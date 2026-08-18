/**
 * Minimal type shim for @mapbox/mapbox-gl-draw.
 * The package ships no TypeScript definitions; this shim keeps tsc happy
 * without pulling in a full third-party @types package.
 */
declare module "@mapbox/mapbox-gl-draw" {
  interface DrawOptions {
    displayControlsDefault?: boolean;
    controls?: {
      polygon?: boolean;
      line_string?: boolean;
      point?: boolean;
      trash?: boolean;
      combine_features?: boolean;
      uncombine_features?: boolean;
    };
    defaultMode?: string;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    styles?: any[];
  }

  class MapboxDraw {
    constructor(options?: DrawOptions);
    changeMode(mode: string): void;
    deleteAll(): this;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    getAll(): { type: "FeatureCollection"; features: any[] };
  }

  export = MapboxDraw;
}
