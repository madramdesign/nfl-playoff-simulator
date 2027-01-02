// Names that the page's own modules share (src/universe/*.js are joined into one script by scripts/build.py). The server
// loads a few of those files directly; the type check needs to know these names exist.
declare var NFLU: any;
declare function sourceState(...a: any[]): any;
