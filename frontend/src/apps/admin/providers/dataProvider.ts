import jsonServerProvider from "ra-data-json-server";
import {
  CreateParams,
  DataProvider,
  HttpError,
  UpdateParams,
  fetchUtils,
} from "react-admin";
import { getAccessToken } from "./authProvider";

// The backend answers errors with RFC 9457 problem details
// ({ title, detail, status }). React Admin only looks at `message`, which is
// empty for those bodies, and then falls back to a generic
// "Server communication error". Surface the detail instead.
export const problemMessage = (body: unknown): string | undefined => {
  if (!body || typeof body !== "object") return undefined;

  const { detail, title } = body as { detail?: unknown; title?: unknown };
  if (typeof detail === "string" && detail !== "") return detail;
  if (typeof title === "string" && title !== "") return title;

  return undefined;
};

export const withProblemDetail = (error: unknown): unknown => {
  if (!(error instanceof HttpError)) return error;

  const message = problemMessage(error.body);
  if (!message) return error;

  return new HttpError(message, error.status, error.body);
};

const httpClient = async (url: string, options: fetchUtils.Options = {}) => {
  if (!options.headers) {
    options.headers = new Headers({ Accept: "application/json" });
  }

  const headers =
    options.headers instanceof Headers
      ? options.headers
      : new Headers(options.headers);

  const token = await getAccessToken();
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  options.headers = headers;

  try {
    return await fetchUtils.fetchJson(url, options);
  } catch (error) {
    throw withProblemDetail(error);
  }
};

const baseProvider = jsonServerProvider("/api/admin", httpClient);

interface OrganizerFormData {
  handle?: string;
  realname?: string;
  email?: string;
  phone?: string;
  slack_handle?: string;
  slack_profile_url?: string;
  discord_handle?: string;
  discord_user_id?: string;
  mediawiki_profile_url?: string;
  pronouns?: string;
  languages?: string[];
  demozoo_id?: number | string;
  first_year_as_organizer?: number | string;
  avatar_url?: string;
  remove_avatar?: boolean;
  media_upload?: {
    rawFile?: File;
  };
  [key: string]: unknown;
}

const ORGANIZER_RESOURCE = "organizers";

const buildOrganizerFormData = (data: OrganizerFormData) => {
  const formData = new FormData();

  formData.append("handle", data.handle || "");
  formData.append("realname", data.realname || "");
  formData.append("email", data.email || "");
  formData.append("phone", data.phone || "");
  formData.append("slack_handle", data.slack_handle || "");
  formData.append("slack_profile_url", data.slack_profile_url || "");
  formData.append("discord_handle", data.discord_handle || "");
  formData.append("discord_user_id", data.discord_user_id || "");
  formData.append("mediawiki_profile_url", data.mediawiki_profile_url || "");
  formData.append("pronouns", data.pronouns || "");
  (data.languages || []).forEach((lang) => formData.append("languages", lang));

  if (data.demozoo_id != null && data.demozoo_id !== "") {
    formData.append("demozoo_id", String(data.demozoo_id));
  }

  if (
    data.first_year_as_organizer != null &&
    data.first_year_as_organizer !== ""
  ) {
    formData.append(
      "first_year_as_organizer",
      String(data.first_year_as_organizer),
    );
  }

  if (data.avatar_url) {
    formData.append("avatar_url", data.avatar_url);
  }

  if (data.remove_avatar) {
    formData.append("remove_avatar", "true");
  }

  if (data.media_upload?.rawFile) {
    formData.append("media_upload", data.media_upload.rawFile);
  }

  return formData;
};

// Without a new file, only the metadata changes. Preserve the existing avatar
// URL unless the form explicitly removed it.
const sendOrganizerWithoutFile = (
  resource: string,
  params: UpdateParams | CreateParams,
  method: "POST" | "PUT",
) => {
  const data = params.data as OrganizerFormData;
  const previousAvatar = (params as UpdateParams).previousData?.avatar_url;
  const removed = data.media_upload === null && !!previousAvatar;

  const { media_upload: _media_upload, ...rest } = data;

  if (removed) {
    rest.remove_avatar = true;
    delete (rest as { avatar_url?: string }).avatar_url;
  } else if (rest.avatar_url === undefined && previousAvatar) {
    rest.avatar_url = previousAvatar;
  }

  const newParams = { ...params, data: rest };

  if (method === "POST") {
    return baseProvider.create(resource, newParams as CreateParams);
  }

  return baseProvider.update(resource, newParams as UpdateParams);
};

const handleOrganizerFileUpload = async (
  resource: string,
  params: UpdateParams | CreateParams,
  method: "POST" | "PUT",
) => {
  const data = params.data as OrganizerFormData;

  if (!data.media_upload?.rawFile) {
    return sendOrganizerWithoutFile(resource, params, method);
  }

  const formData = buildOrganizerFormData(data);
  const id = "id" in params ? params.id : "";

  const url =
    method === "PUT"
      ? `/api/admin/${ORGANIZER_RESOURCE}/${id}`
      : `/api/admin/${ORGANIZER_RESOURCE}`;

  const token = await getAccessToken();

  const headers = new Headers();
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  return fetch(url, {
    method: method,
    headers: headers,
    body: formData,
  })
    .then(async (response) => {
      if (!response.ok) {
        const errBody = await response.text();
        let parsed: unknown;
        try {
          parsed = JSON.parse(errBody);
        } catch {
          parsed = undefined;
        }

        throw new HttpError(
          problemMessage(parsed) || errBody || response.statusText,
          response.status,
          parsed ?? errBody,
        );
      }
      return response.json();
    })
    .then((json) => ({ data: json }));
};

export const dataProvider: DataProvider = {
  ...baseProvider,

  create: (resource, params) => {
    if (resource === ORGANIZER_RESOURCE) {
      return handleOrganizerFileUpload(resource, params, "POST");
    }
    return baseProvider.create(resource, params);
  },

  update: (resource, params) => {
    if (resource === ORGANIZER_RESOURCE) {
      return handleOrganizerFileUpload(resource, params, "PUT");
    }
    return baseProvider.update(resource, params);
  },
};
