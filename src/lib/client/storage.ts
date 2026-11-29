'use client';

import type { ResearchSource } from '@/lib/research/events';
import type { SearchMode } from '@/lib/people/types';

/**
 * History lives in the browser (localStorage): no database to set up.
 * Every access is wrapped because storage can be blocked or full.
 */
const SEARCHES_KEY = 'peoplehub:searches:v2';
const REPORTS_KEY = 'peoplehub:reports:v2';
const MAX_SEARCHES = 30;
const MAX_REPORTS = 20;

export interface SavedSearch {
  query: string;
  mode: SearchMode;
  count: number;
  at: number;
}

export interface SavedReport {
  personId: string;
  name: string;
  headline?: string;
  report: string;
  sources: ResearchSource[];
  model: string;
  at: number;
}

function read<T>(key: string): T[] {
  try {
    const raw = window.localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function write<T>(key: string, items: T[]) {
  try {
    window.localStorage.setItem(key, JSON.stringify(items));
    window.dispatchEvent(new Event('peoplehub:storage'));
  } catch {
    // Storage blocked or full: history is a convenience, so skip it.
  }
}

export function listSearches(): SavedSearch[] {
  return read<SavedSearch>(SEARCHES_KEY);
}

export function saveSearch(search: SavedSearch) {
  const rest = listSearches().filter(
    (item) => !(item.query.toLowerCase() === search.query.toLowerCase() && item.mode === search.mode),
  );
  write(SEARCHES_KEY, [search, ...rest].slice(0, MAX_SEARCHES));
}

export function listReports(): SavedReport[] {
  return read<SavedReport>(REPORTS_KEY);
}

export function getReport(personId: string): SavedReport | undefined {
  return listReports().find((item) => item.personId === personId);
}

export function saveReport(report: SavedReport) {
  const rest = listReports().filter((item) => item.personId !== report.personId);
  write(REPORTS_KEY, [report, ...rest].slice(0, MAX_REPORTS));
}

export function clearHistory(kind: 'searches' | 'reports') {
  write(kind === 'searches' ? SEARCHES_KEY : REPORTS_KEY, []);
}
