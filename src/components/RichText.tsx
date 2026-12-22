const TICK = String.fromCharCode(96);

/** Renders backtick-delimited spans as inline code chips. */
export default function RichText({ text }: { text: string }) {
  const parts = text.split(TICK);
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <code className="inline-code" key={i}>
            {part}
          </code>
        ) : (
          <span key={i}>{part}</span>
        ),
      )}
    </>
  );
}
