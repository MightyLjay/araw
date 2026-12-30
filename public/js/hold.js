// How tall the briefing has to be, so that nothing under it moves while the sun is dragged.

/**
 * A briefing is a stack of pieces, each a [kind, text]. measure(pieces) says how tall each one is.
 * That is slow on a phone, and most of the words stay the same when a task is ticked off, so every
 * piece is measured once: again only for another width, or after forget().
 */
export function createRuler(measure) {
  let known = new Map();
  let at;
  const name = (piece) => piece.join('\n');
  return {
    forget() { known.clear(); },
    /** The height of the tallest version, in whole pixels. */
    tallest(versions, width) {
      if (width !== at) known.clear();
      at = width;
      const pieces = new Map(versions.flat().map((piece) => [name(piece), piece]));
      const fresh = [...pieces].filter(([key]) => !known.has(key));
      const heights = fresh.length ? measure(fresh.map(([, piece]) => piece)) : [];
      fresh.forEach(([key], i) => known.set(key, heights[i]));
      known = new Map([...known].filter(([key]) => pieces.has(key)));
      return Math.ceil(Math.max(...versions.map((version) => version.reduce((sum, piece) => sum + known.get(name(piece)), 0))));
    },
  };
}
