import Feed from "@/components/app/Feed";

export const metadata = { title: "Briefings — Agent11" };

export default function Page() {
  return (
    <div className="page">
      <header className="page-head">
        <h1 className="h1">Briefings</h1>
        <p className="lead">Every answer Agent11 has brought back, newest first.</p>
      </header>
      <Feed />
    </div>
  );
}
