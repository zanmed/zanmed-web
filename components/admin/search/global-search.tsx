"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Search,
  X,
  Package,
  FolderTree,
  Layers,
  MessageCircle,
  Newspaper,
  Loader2,
} from "lucide-react";
import { globalSearch } from "@/lib/actions/search";
import {
  MIN_QUERY_LENGTH,
  normalizeQuery,
  type SearchResult,
  type SearchResultType,
} from "@/lib/admin-search";

const TYPE_ICON: Record<SearchResultType, typeof Package> = {
  product: Package,
  category: FolderTree,
  collection: Layers,
  "whatsapp-order": MessageCircle,
  blog: Newspaper,
};

const TYPE_LABEL: Record<SearchResultType, string> = {
  product: "Product",
  category: "Category",
  collection: "Collection",
  "whatsapp-order": "WhatsApp Order",
  blog: "Blog",
};

const DEBOUNCE_MS = 250;

export function GlobalSearch() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [active, setActive] = useState(0);

  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  // Incremented for every search and on close, so a slow response from an older
  // query can never overwrite the results of a newer one.
  const requestId = useRef(0);
  const router = useRouter();
  const listId = useId();

  const trimmed = normalizeQuery(query);
  const tooShort = trimmed.length < MIN_QUERY_LENGTH;

  // Cmd/Ctrl+K toggles, Escape closes.
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      } else if (e.key === "Escape") {
        setOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Focus on open; reset everything (and invalidate in-flight requests) on close.
  useEffect(() => {
    if (open) {
      const raf = requestAnimationFrame(() => inputRef.current?.focus());
      return () => cancelAnimationFrame(raf);
    }
    requestId.current++;
    setQuery("");
    setResults([]);
    setLoading(false);
    setFailed(false);
    setActive(0);
  }, [open]);

  // Debounced search with stale-response protection.
  useEffect(() => {
    if (!open) return;
    if (tooShort) {
      requestId.current++;
      setResults([]);
      setLoading(false);
      setFailed(false);
      return;
    }

    const id = ++requestId.current;
    setLoading(true);
    const handle = setTimeout(async () => {
      try {
        const data = await globalSearch(trimmed);
        if (id !== requestId.current) return; // a newer search started
        setResults(data);
        setActive(0);
        setFailed(false);
      } catch {
        if (id !== requestId.current) return;
        setFailed(true);
      } finally {
        if (id === requestId.current) setLoading(false);
      }
    }, DEBOUNCE_MS);

    return () => clearTimeout(handle);
  }, [trimmed, tooShort, open]);

  // Keep the highlighted row visible when navigating with the keyboard.
  useEffect(() => {
    listRef.current
      ?.querySelector<HTMLElement>(`[data-index="${active}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [active]);

  function select(result: SearchResult) {
    setOpen(false);
    router.push(result.href);
  }

  function onInputKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (results.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => (i + 1) % results.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => (i - 1 + results.length) % results.length);
    } else if (e.key === "Home") {
      e.preventDefault();
      setActive(0);
    } else if (e.key === "End") {
      e.preventDefault();
      setActive(results.length - 1);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const picked = results[active];
      if (picked) select(picked);
    }
  }

  const optionId = (i: number) => `${listId}-option-${i}`;

  return (
    <>
      <button
        aria-label="Search"
        onClick={() => setOpen(true)}
        className="text-ink/70 transition-colors hover:text-ink"
      >
        <Search size={16} className="sm:h-4.5 sm:w-4.5 md:h-5 md:w-5" />
      </button>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Search the dashboard"
          className="fixed inset-0 z-50 flex items-start justify-center bg-ink/40 px-4 pt-[12vh]"
        >
          <div
            className="absolute inset-0"
            onClick={() => setOpen(false)}
            aria-hidden
          />
          <div className="relative w-full max-w-lg min-w-0 overflow-hidden rounded-lg bg-paper shadow-xl ring-1 ring-ink/10">
            <div className="flex w-full min-w-0 items-center gap-2 border-b border-border px-3 py-2.5">
              <Search size={16} className="shrink-0 text-ink/40" />
              <input
                ref={inputRef}
                role="combobox"
                aria-expanded={results.length > 0}
                aria-controls={listId}
                aria-activedescendant={
                  results.length > 0 ? optionId(active) : undefined
                }
                aria-autocomplete="list"
                autoComplete="off"
                spellCheck={false}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={onInputKeyDown}
                placeholder="Search products, categories, collections, orders, blogs…"
                className="w-full min-w-0 bg-transparent text-sm outline-none placeholder:text-ink/40"
              />
              {loading && (
                <Loader2
                  size={14}
                  aria-label="Searching"
                  className="shrink-0 animate-spin text-ink/40"
                />
              )}
              <button
                onClick={() => setOpen(false)}
                aria-label="Close search"
                className="shrink-0 text-ink/40 hover:text-ink"
              >
                <X size={15} />
              </button>
            </div>

            <div
              ref={listRef}
              id={listId}
              role="listbox"
              aria-label="Search results"
              className="max-h-80 w-full min-w-0 overflow-y-auto"
            >
              {tooShort && (
                <p className="px-3 py-6 text-center text-xs text-ink/50">
                  Type at least {MIN_QUERY_LENGTH} characters to search.
                </p>
              )}
              {!tooShort && failed && (
                <p
                  role="alert"
                  className="px-3 py-6 text-center text-xs text-red-600"
                >
                  Search failed. Please try again.
                </p>
              )}
              {!tooShort && !failed && !loading && results.length === 0 && (
                <p className="px-3 py-6 text-center text-xs text-ink/50">
                  No results for &ldquo;{trimmed}&rdquo;.
                </p>
              )}
              {!tooShort &&
                !failed &&
                results.map((result, i) => {
                  const Icon = TYPE_ICON[result.type];
                  const isActive = i === active;
                  return (
                    <button
                      key={`${result.type}-${result.id}`}
                      id={optionId(i)}
                      data-index={i}
                      role="option"
                      aria-selected={isActive}
                      onClick={() => select(result)}
                      onMouseMove={() => setActive(i)}
                      className={`flex w-full min-w-0 items-center gap-3 px-3 py-2 text-left transition-colors ${
                        isActive ? "bg-ink/5" : ""
                      } ${loading ? "opacity-60" : ""}`}
                    >
                      <Icon size={15} className="shrink-0 text-ink/40" />
                      <span className="min-w-0 flex-1 truncate text-sm">
                        {result.title}{" "}
                        <span className="text-xs text-ink/40">
                          {result.subtitle}
                        </span>
                      </span>
                      <span className="shrink-0 text-[10px] uppercase tracking-widest text-ink/40">
                        {TYPE_LABEL[result.type]}
                      </span>
                    </button>
                  );
                })}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
