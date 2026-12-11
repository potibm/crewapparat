import { useEffect, useState } from "react";
import { useAppConfig } from "@core/config/useConfig";
import { EmbedApiError, appUrl, embedGet } from "./embedApi";
import type { EmbedProblem } from "./embedApi";
import { useEmbedSession } from "./useEmbedSession";
import { groupShiftsByDay, isRunning } from "./shifts";
import type { MyShiftsResponse } from "./shifts";
import { EmbedLayout, Loading, ProblemPanel, SignInPanel } from "./EmbedLayout";

const REFRESH_MS = 5 * 60 * 1000;

export const MyShiftsWidget = () => {
  const session = useEmbedSession();
  const { date_locale: locale } = useAppConfig();
  const [data, setData] = useState<MyShiftsResponse | null>(null);
  const [problem, setProblem] = useState<EmbedProblem | null>(null);
  const [now, setNow] = useState(() => new Date());
  const { markSignedOut } = session;

  // Forget the previous user's shifts as soon as the session ends, so a
  // different user signing in on the same tab never sees them, not even
  // for the first render before the new request completes.
  if (session.state !== "signed_in" && (data !== null || problem !== null)) {
    setData(null);
    setProblem(null);
  }

  useEffect(() => {
    if (session.state !== "signed_in") return;

    let controller = new AbortController();

    const load = () => {
      controller.abort();
      controller = new AbortController();
      const { signal } = controller;
      embedGet<MyShiftsResponse>("/api/admin/me/shifts?limit=20", signal)
        .then((res) => {
          if (signal.aborted) return;
          setData(res);
          setProblem(null);
          setNow(new Date());
        })
        .catch((err: unknown) => {
          if (signal.aborted) return;
          const p = err instanceof EmbedApiError ? err.problem : "error";
          if (p === "signed_out") markSignedOut();
          setProblem(p);
        });
    };

    load();
    const timer = globalThis.setInterval(load, REFRESH_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") load();
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      controller.abort();
      globalThis.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [session.state, markSignedOut]);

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

  if (session.state === "loading" || !data) {
    return (
      <EmbedLayout>
        <Loading />
      </EmbedLayout>
    );
  }

  const time = new Intl.DateTimeFormat(locale, {
    hour: "2-digit",
    minute: "2-digit",
  });
  const days = groupShiftsByDay(data.shifts, locale);

  return (
    <EmbedLayout>
      {days.length === 0 ? (
        <div className="flex flex-1 items-center justify-center text-center opacity-70">
          No upcoming shifts.
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto">
          {days.map((day) => (
            <section key={day.key} className="mb-2">
              <h2 className="text-xs font-semibold uppercase tracking-wide opacity-60">
                {day.label}
              </h2>
              <ul>
                {day.shifts.map((s) => (
                  <li
                    key={`${s.role}-${s.start}`}
                    className="flex items-baseline gap-2 py-0.5"
                  >
                    <span className="tabular-nums">
                      {time.format(new Date(s.start))}–
                      {time.format(new Date(s.end))}
                    </span>
                    <span>{s.title}</span>
                    {isRunning(s, now) && (
                      <span className="rounded bg-green-600 px-1.5 text-xs text-white">
                        now
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
      <a
        href={appUrl("/")}
        target="_blank"
        rel="noopener noreferrer"
        className="text-xs text-indigo-600 underline dark:text-indigo-300"
      >
        Open Crewapparat
      </a>
    </EmbedLayout>
  );
};
