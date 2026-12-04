import { useCallback, useEffect, useState } from "react";
import {
  fetchMe,
  getAccessToken,
  getMeProblem,
  invalidateMe,
  type MeProblem,
} from "../../providers/authProvider";
import type { CodeOfConductRecord } from "../../resources/code-of-conduct/code-of-conduct.types";

export type MyCodeOfConduct = CodeOfConductRecord;

// "unavailable": the user is logged in, but no organizer record could be
// resolved for them; `problem` says why.
type GateState = "checking" | "accepted" | "required" | "unavailable";

export const useMyCodeOfConduct = () => {
  const [state, setState] = useState<GateState>("checking");
  const [codeOfConduct, setCodeOfConduct] = useState<MyCodeOfConduct | null>(
    null,
  );
  const [problem, setProblem] = useState<MeProblem | null>(null);

  const load = useCallback(async () => {
    setState("checking");

    const me = await fetchMe();

    if (!me) {
      // Without an organizer record the user can neither accept anything nor
      // see any resource: explain why instead of rendering an empty page.
      const meProblem = getMeProblem();
      setProblem(meProblem);
      setState(meProblem ? "unavailable" : "accepted");

      return;
    }

    setProblem(null);

    if (!me.code_of_conduct || me.code_of_conduct_accepted_at) {
      setState("accepted");

      return;
    }

    setCodeOfConduct(me.code_of_conduct);
    setState("required");
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const accept = useCallback(async () => {
    if (!codeOfConduct) return;

    const token = await getAccessToken();

    if (!token) throw new Error("Not authenticated");

    const response = await fetch("/api/admin/me/code-of-conduct/accept", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ code_of_conduct_id: codeOfConduct.id }),
    });

    if (response.status === 409) {
      // A different version was published in the meantime: reload the prompt.
      invalidateMe();
      await load();

      throw new Error(
        "The Code of Conduct changed. Please review the current version and confirm again.",
      );
    }

    if (!response.ok) {
      throw new Error(
        `Failed to accept the Code of Conduct (${response.status})`,
      );
    }

    invalidateMe();
    await load();
  }, [codeOfConduct, load]);

  return { state, codeOfConduct, problem, accept };
};
