/**
 * The wordmark, full size. The background shader (components/beacon) draws it, so
 * the slide itself holds only the heading for screen readers.
 */
export default function Intro() {
  return <h1 className="sr-only">Randombranch</h1>;
}
