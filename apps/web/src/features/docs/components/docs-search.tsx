"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import styles from "./docs-search.module.css";

type SearchEntry = {
  href: string;
  title: string;
  context: string;
  text: string;
};

type DocsSearchProps = {
  entries: SearchEntry[];
};

const MAX_RESULTS = 8;

function matches(entry: SearchEntry, terms: string[]) {
  const haystack = `${entry.title} ${entry.context} ${entry.text}`.toLowerCase();
  return terms.every((term) => haystack.includes(term));
}

export function DocsSearch({ entries }: DocsSearchProps) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  const results = terms.length
    ? entries.filter((entry) => matches(entry, terms)).slice(0, MAX_RESULTS)
    : [];

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        input.current?.focus();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  function go(href: string) {
    setQuery("");
    input.current?.blur();
    router.push(href);
  }

  return (
    <div className={styles.search}>
      <svg viewBox="0 0 16 16" aria-hidden="true" className={styles.icon}>
        <circle cx="7" cy="7" r="4.75" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <path d="m10.5 10.5 3 3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
      <input
        ref={input}
        type="search"
        className={styles.input}
        placeholder="Search docs"
        aria-label="Search docs"
        role="combobox"
        aria-expanded={results.length > 0}
        aria-controls="docs-search-results"
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setActive(0);
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            const step = event.key === "ArrowDown" ? 1 : -1;
            setActive((current) => (current + step + results.length) % Math.max(results.length, 1));
          }
          if (event.key === "Enter" && results[active]) {
            go(results[active].href);
          }
          if (event.key === "Escape") {
            setQuery("");
            event.currentTarget.blur();
          }
        }}
      />
      <kbd className={styles.kbd}>⌘K</kbd>
      {terms.length > 0 && (
        <ul id="docs-search-results" className={styles.results} role="listbox">
          {results.length === 0 && <li className={styles.empty}>No results</li>}
          {results.map((entry, index) => (
            <li key={entry.href} role="option" aria-selected={index === active}>
              <button
                type="button"
                className={index === active ? `${styles.result} ${styles.selected}` : styles.result}
                onMouseEnter={() => setActive(index)}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => go(entry.href)}
              >
                <span>{entry.title}</span>
                <small>{entry.context}</small>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
