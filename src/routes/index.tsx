import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  component: HomePage,
});

function HomePage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-2">
      <h1 className="text-3xl font-semibold text-slate-900">POS</h1>
      <p className="text-slate-500">Offline-first retail point of sale.</p>
      <div className="mt-4 flex gap-4">
        <Link to="/login" className="text-blue-600 hover:underline">
          Log in
        </Link>
        <Link to="/register" className="text-blue-600 hover:underline">
          Register
        </Link>
        <Link to="/catalog" className="text-blue-600 hover:underline">
          Catalog
        </Link>
        <Link to="/inventory" className="text-blue-600 hover:underline">
          Inventory
        </Link>
      </div>
    </main>
  );
}
