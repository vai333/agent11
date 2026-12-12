import Link from "next/link";

export const metadata = { title: "Command Center — Agent11" };

export default function Command() {
  return (
    <main className="soon">
      <p className="ch-meta">Command center</p>
      <h1 className="display soon-title">Opening soon</h1>
      <p className="soon-lede">
        Speak a command, review the call plan, dispatch. The Command Center is being built right now.
      </p>
      <Link className="pill" href="/">
        <span className="pill-in" data-t="Back to the story">Back to the story</span>
      </Link>
    </main>
  );
}
