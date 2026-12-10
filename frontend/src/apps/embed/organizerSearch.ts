export interface OrganizerSuggestion {
  id: string;
  handle: string;
  realname?: string;
  slug: string;
  avatar_url?: string;
}

export const organizerSearchPath = (query: string): string =>
  `/organizer-search?q=${encodeURIComponent(query.trim())}`;

export const organizerShowPath = (o: OrganizerSuggestion): string =>
  `/organizers/${encodeURIComponent(o.id)}/show`;
