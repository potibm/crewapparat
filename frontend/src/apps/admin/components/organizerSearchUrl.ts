/**
 * Builds the organizer list URL with the search filter applied.
 * React Admin keeps list filters as JSON in the `filter` query parameter.
 */
export const organizerListSearchUrl = (query: string): string => {
  const q = query.trim();
  if (!q) return "/organizers";
  const params = new URLSearchParams({ filter: JSON.stringify({ q }) });
  return `/organizers?${params.toString()}`;
};
