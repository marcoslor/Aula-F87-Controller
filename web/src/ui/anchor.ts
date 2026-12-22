type At = [number, number];
let listener: ((at: At) => void) | null = null;

/** The scene says where the strip in view is, many times a second, so this goes around React. */
export const anchorTo = (at: At) => listener?.(at);

export function onAnchor(then: (at: At) => void): () => void {
  listener = then;
  return () => {
    listener = null;
  };
}
