import { Navigate, useSearchParams } from "react-router";
import { organizerListSearchUrl } from "./organizerSearchUrl";

/**
 * Stable search entry point for external tools: `/organizer-search?q=<term>`.
 * Dashboards such as gethomepage can only append the term to a fixed URL,
 * which React Admin's JSON filter format does not allow directly.
 */
export const OrganizerSearchRedirect = () => {
  const [params] = useSearchParams();
  return (
    <Navigate to={organizerListSearchUrl(params.get("q") ?? "")} replace />
  );
};

export default OrganizerSearchRedirect;
