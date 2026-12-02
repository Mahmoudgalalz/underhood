import { Wordmark } from "./Wordmark";

export function LegalPage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-[720px] px-6 py-8">
      <Wordmark />
      <main className="mt-12 space-y-4 text-text-secondary [&_h2]:mt-8 [&_h2]:font-display [&_h2]:text-heading [&_h2]:font-semibold [&_h2]:text-text-primary">
        <h1 className="font-display text-display font-semibold text-text-primary">{title}</h1>
        {children}
      </main>
    </div>
  );
}
