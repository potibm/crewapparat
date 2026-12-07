import { getAccessToken } from "../../providers/authProvider";

export interface MyCalendar {
  active: boolean;
  url?: string;
  created_at?: string;
  last_used_at?: string;
}

const ENDPOINT = "/api/admin/me/calendar";

const request = async (method: "GET" | "POST" | "DELETE") => {
  const token = await getAccessToken();
  const response = await fetch(ENDPOINT, {
    method,
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });

  if (!response.ok) {
    throw new Error(`Calendar request failed: ${response.status}`);
  }

  return response;
};

export const fetchMyCalendar = async (): Promise<MyCalendar> =>
  (await request("GET")).json() as Promise<MyCalendar>;

export const createMyCalendar = async (): Promise<MyCalendar> =>
  (await request("POST")).json() as Promise<MyCalendar>;

export const deleteMyCalendar = async (): Promise<void> => {
  await request("DELETE");
};

/** webcal:// makes calendar apps offer to subscribe instead of downloading. */
export const toWebcalUrl = (url: string): string =>
  url.replace(/^https?:\/\//, "webcal://");
