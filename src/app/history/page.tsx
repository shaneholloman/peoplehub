'use client';

import Link from 'next/link';
import { useSyncExternalStore } from 'react';
import { FileText, Search, Trash2 } from 'lucide-react';
import { searchHref } from '@/lib/search-href';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { clearHistory, listReports, listSearches, type SavedReport, type SavedSearch } from '@/lib/client/storage';
import { timeAgo } from '@/lib/utils';

const EMPTY: never[] = [];

function subscribe(callback: () => void) {
  window.addEventListener('peoplehub:storage', callback);
  window.addEventListener('storage', callback);
  return () => {
    window.removeEventListener('peoplehub:storage', callback);
    window.removeEventListener('storage', callback);
  };
}

// useSyncExternalStore needs a stable snapshot, so cache by the raw value.
function cached<T>(read: () => T[]) {
  let lastJson = '';
  let last: T[] = [];
  return () => {
    const next = read();
    const json = JSON.stringify(next);
    if (json !== lastJson) {
      lastJson = json;
      last = next;
    }
    return last;
  };
}

const readSearches = cached<SavedSearch>(listSearches);
const readReports = cached<SavedReport>(listReports);

export default function HistoryPage() {
  const searches = useSyncExternalStore(subscribe, readSearches, () => EMPTY);
  const reports = useSyncExternalStore(subscribe, readReports, () => EMPTY);

  return (
    <main className="mx-auto max-w-4xl space-y-10 px-4 py-8">
      <div>
        <h1 className="font-display text-3xl font-semibold">History</h1>
        <p className="mt-1 text-sm text-muted-foreground">Saved in this browser only.</p>
      </div>

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <FileText className="size-5 text-primary" aria-hidden />
            Research briefs
          </h2>
          {reports.length ? (
            <Button variant="ghost" size="sm" onClick={() => clearHistory('reports')}>
              <Trash2 aria-hidden />
              Clear
            </Button>
          ) : null}
        </div>
        {reports.length === 0 ? (
          <p className="text-sm text-muted-foreground">No briefs yet. Open a profile and generate one.</p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {reports.map((report) => (
              <li key={report.personId}>
                <Card className="relative p-4 transition-shadow hover:shadow-md">
                  <Link href={`/people/${encodeURIComponent(report.personId)}`} className="font-medium after:absolute after:inset-0">
                    {report.name}
                  </Link>
                  {report.headline ? <p className="line-clamp-1 text-sm text-muted-foreground">{report.headline}</p> : null}
                  <p className="mt-2 text-xs text-muted-foreground">
                    {timeAgo(report.at)} · {report.sources.filter((source) => source.ref).length} sources
                  </p>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <Search className="size-5 text-primary" aria-hidden />
            Searches
          </h2>
          {searches.length ? (
            <Button variant="ghost" size="sm" onClick={() => clearHistory('searches')}>
              <Trash2 aria-hidden />
              Clear
            </Button>
          ) : null}
        </div>
        {searches.length === 0 ? (
          <p className="text-sm text-muted-foreground">No searches yet.</p>
        ) : (
          <ul className="divide-y rounded-xl border bg-card">
            {searches.map((search) => (
              <li key={`${search.mode}:${search.query}`}>
                <Link
                  href={searchHref(search.query, search.mode)}
                  className="flex items-center justify-between gap-4 px-4 py-3 hover:bg-accent"
                >
                  <span className="min-w-0 truncate">{search.query}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {search.mode === 'smart' ? 'Smart' : 'Instant'} · {search.count} · {timeAgo(search.at)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
