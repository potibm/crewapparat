import { useEffect, useState } from "react";
import type { OrganizerRecord } from "@admin/resources/organizer/organizer.types";
import { EmbedApiError, embedGet, openInApp } from "./embedApi";
import type { EmbedProblem } from "./embedApi";
import { organizerContacts } from "./organizerContacts";
import { organizerShowPath } from "./organizerSearch";
import type { OrganizerSuggestion } from "./organizerSearch";
import { Loading, ProblemPanel } from "./EmbedLayout";

/**
 * Contact options of the organizer picked in the search widget. Loads the
 * record from the regular organizer endpoint with the widget's own login, so
 * it shows exactly what the user may see in Crewapparat itself.
 */
export const OrganizerContactCard = ({
  organizer,
  onBack,
  onSignedOut,
}: {
  organizer: OrganizerSuggestion;
  onBack: () => void;
  onSignedOut: () => void;
}) => {
  const [record, setRecord] = useState<OrganizerRecord | null>(null);
  const [problem, setProblem] = useState<EmbedProblem | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    embedGet<OrganizerRecord>(
      `/api/admin/organizers/${encodeURIComponent(organizer.id)}`,
      controller.signal,
    )
      .then(setRecord)
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        const p = err instanceof EmbedApiError ? err.problem : "error";
        if (p === "signed_out") onSignedOut();
        setProblem(p);
      });
    return () => controller.abort();
  }, [organizer.id, onSignedOut]);

  const back = (
    <button
      type="button"
      onClick={onBack}
      className="self-start text-xs text-indigo-600 underline dark:text-indigo-300"
    >
      ← Back to search
    </button>
  );

  if (problem && problem !== "signed_out") {
    return (
      <>
        {back}
        <ProblemPanel problem={problem} />
      </>
    );
  }

  if (!record) {
    return (
      <>
        {back}
        <Loading />
      </>
    );
  }

  const contacts = organizerContacts(record);

  return (
    <>
      {back}
      <div className="flex items-center gap-2">
        {organizer.avatar_url ? (
          <img
            src={organizer.avatar_url}
            alt=""
            className="h-10 w-10 rounded-full object-cover"
          />
        ) : null}
        <div className="min-w-0">
          <div className="font-semibold">
            {record.handle}
            {record.pronouns && (
              <span className="ml-1 text-xs font-normal opacity-70">
                ({record.pronouns})
              </span>
            )}
          </div>
          {record.realname && (
            <div className="truncate opacity-70">{record.realname}</div>
          )}
        </div>
      </div>
      <dl className="grid flex-1 grid-cols-[auto_1fr] content-start gap-x-3 gap-y-1 overflow-y-auto">
        {contacts.length === 0 && (
          <dd className="col-span-2 opacity-70">No contact details.</dd>
        )}
        {contacts.map((c) => (
          <div key={c.kind} className="contents">
            <dt className="opacity-60">{c.label}</dt>
            <dd className="truncate">
              {c.href ? (
                <a
                  href={c.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-indigo-600 underline dark:text-indigo-300"
                >
                  {c.value}
                </a>
              ) : (
                c.value
              )}
            </dd>
          </div>
        ))}
      </dl>
      <button
        type="button"
        onClick={() => openInApp(organizerShowPath(organizer))}
        className="self-start text-xs text-indigo-600 underline dark:text-indigo-300"
      >
        Open full profile
      </button>
    </>
  );
};
