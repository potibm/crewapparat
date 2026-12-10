import { useEffect, useId, useState, type KeyboardEvent } from "react";
import { EmbedApiError, embedGet, openInApp } from "./embedApi";
import type { EmbedProblem } from "./embedApi";
import { useEmbedSession } from "./useEmbedSession";
import { OrganizerContactCard } from "./OrganizerContactCard";
import { organizerSearchPath } from "./organizerSearch";
import type { OrganizerSuggestion } from "./organizerSearch";
import { EmbedLayout, Loading, ProblemPanel, SignInPanel } from "./EmbedLayout";

const MIN_QUERY_LENGTH = 2;
const DEBOUNCE_MS = 200;

export const OrganizerSearchWidget = () => {
  const session = useEmbedSession();
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<OrganizerSuggestion[]>([]);
  const [active, setActive] = useState(-1);
  const [problem, setProblem] = useState<EmbedProblem | null>(null);
  const [selected, setSelected] = useState<OrganizerSuggestion | null>(null);
  const listId = useId();
  const { markSignedOut } = session;

  const trimmed = query.trim();
  const searchable = trimmed.length >= MIN_QUERY_LENGTH;

  useEffect(() => {
    if (session.state !== "signed_in" || !searchable) return;

    const controller = new AbortController();
    const timer = globalThis.setTimeout(() => {
      embedGet<OrganizerSuggestion[]>(
        `/api/admin/organizers/suggest?q=${encodeURIComponent(trimmed)}`,
        controller.signal,
      )
        .then((data) => {
          setItems(data);
          setActive(-1);
          setProblem(null);
        })
        .catch((err: unknown) => {
          if (controller.signal.aborted) return;
          const p = err instanceof EmbedApiError ? err.problem : "error";
          if (p === "signed_out") markSignedOut();
          setProblem(p);
        });
    }, DEBOUNCE_MS);

    return () => {
      controller.abort();
      globalThis.clearTimeout(timer);
    };
  }, [trimmed, searchable, session.state, markSignedOut]);

  const visible = searchable ? items : [];

  const choose = (item?: OrganizerSuggestion) => {
    if (item) {
      setSelected(item);
    } else if (trimmed) {
      openInApp(organizerSearchPath(trimmed));
    }
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => Math.min(i + 1, visible.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, -1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      choose(visible[active]);
    } else if (e.key === "Escape") {
      setQuery("");
    }
  };

  if (session.state === "loading") {
    return (
      <EmbedLayout>
        <Loading />
      </EmbedLayout>
    );
  }

  if (session.state === "signed_out") {
    return (
      <EmbedLayout>
        <SignInPanel onSignIn={session.signIn} error={session.error} />
      </EmbedLayout>
    );
  }

  if (problem && problem !== "signed_out") {
    return (
      <EmbedLayout>
        <ProblemPanel problem={problem} />
      </EmbedLayout>
    );
  }

  if (selected) {
    return (
      <EmbedLayout>
        <OrganizerContactCard
          organizer={selected}
          onBack={() => setSelected(null)}
          onSignedOut={markSignedOut}
        />
      </EmbedLayout>
    );
  }

  return (
    <EmbedLayout>
      <input
        type="search"
        role="combobox"
        aria-expanded={visible.length > 0}
        aria-controls={listId}
        aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
        aria-label="Search organizers"
        placeholder="Search organizers…"
        autoComplete="off"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={onKeyDown}
        className="w-full rounded border border-gray-300 bg-white/80 px-3 py-1.5 outline-none focus:border-indigo-500 dark:border-gray-600 dark:bg-gray-900/60"
      />
      <ul id={listId} role="listbox" className="flex-1 overflow-y-auto">
        {visible.map((o, i) => (
          <li
            key={o.id}
            id={`${listId}-${i}`}
            role="option"
            aria-selected={i === active}
            onMouseDown={(e) => {
              // Keep focus in the input; open on click.
              e.preventDefault();
              choose(o);
            }}
            onMouseEnter={() => setActive(i)}
            className={`flex cursor-pointer items-center gap-2 rounded px-2 py-1 ${
              i === active ? "bg-indigo-600/20" : ""
            }`}
          >
            {o.avatar_url ? (
              <img
                src={o.avatar_url}
                alt=""
                className="h-6 w-6 rounded-full object-cover"
              />
            ) : (
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-gray-400/40 text-xs">
                {o.handle.slice(0, 1).toUpperCase()}
              </span>
            )}
            <span className="font-medium">{o.handle}</span>
            {o.realname && (
              <span className="truncate opacity-70">{o.realname}</span>
            )}
          </li>
        ))}
        {searchable && visible.length === 0 && (
          <li className="px-2 py-1 opacity-70">No matches</li>
        )}
      </ul>
    </EmbedLayout>
  );
};
