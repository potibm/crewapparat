import { useEffect, useState } from "react";
import {
  Edit,
  TabbedForm,
  FormTab,
  TextInput,
  AutocompleteArrayInput,
  AutocompleteInput,
  NumberInput,
  useEditContext,
  useGetIdentity,
  usePermissions,
  useRedirect,
  useNotify,
  useGetList,
} from "react-admin";
import { Box, Link, Stack } from "@mui/material";
import MoreVertIcon from "@mui/icons-material/MoreVert";
import { useAppConfig } from "@core/config/useConfig";
import { PARTICIPATION_TAB_PATH } from "../../components/participation/participationReminder.logic";
import { AvatarCropInput } from "./AvatarCropInput";
import { CalendarLinkSection } from "./CalendarLinkSection";
import { DemozooScenerInput } from "./DemozooScenerInput";
import { ParticipationSection } from "./ParticipationSection";
import {
  validateDiscordUserId,
  validateEmail,
  validateHandle,
} from "./organizerValidation";

const validateSlackProfileUrl = (value?: string) =>
  value && !/^https:\/\/[a-z0-9-]+\.slack\.com\/team\/[A-Za-z0-9]+$/.test(value)
    ? "Must be https://<workspace>.slack.com/team/<id>"
    : undefined;

const validateHttpUrl = (value?: string) => {
  if (!value) return undefined;
  try {
    const u = new URL(value);
    if (u.protocol !== "http:" && u.protocol !== "https:")
      return "Must be a valid http(s) URL";
  } catch {
    return "Must be a valid URL";
  }
  return undefined;
};

const OrganizerEditForm = () => {
  const { record, isPending } = useEditContext();
  const { data: identity } = useGetIdentity();
  const { permissions } = usePermissions();
  const redirect = useRedirect();
  const notify = useNotify();
  const config = useAppConfig();

  const { data: eventYears } = useGetList("event-years", {
    pagination: { page: 1, perPage: 100 },
  });
  const activeYear = eventYears?.find(
    (y: { is_active?: boolean; year: string }) => y.is_active,
  )?.year;

  const [extraPronouns, setExtraPronouns] = useState<string[]>([]);
  const [extraLanguages, setExtraLanguages] = useState<string[]>([]);

  const pronounChoices = Array.from(
    new Set([
      ...(config.form.pronoun_options ?? []),
      ...extraPronouns,
      ...(record?.pronouns ? [record.pronouns] : []),
    ]),
  ).map((value) => ({ id: value, name: value }));

  const languageChoices = Array.from(
    new Set([
      ...(config.form.language_options ?? []),
      ...extraLanguages,
      ...(record?.languages ?? []),
    ]),
  ).map((value) => ({ id: value, name: value }));

  useEffect(() => {
    if (isPending || !record) return;
    const isAdmin = Array.isArray(permissions) && permissions.includes("admin");
    if (!isAdmin && record.id !== identity?.id) {
      notify("Access denied", { type: "error" });
      redirect("/organizers");
    }
  }, [record, identity, permissions, isPending, redirect, notify]);

  return (
    <>
      <TabbedForm
        defaultValues={(rec: { avatar_url?: string }) => ({
          media_upload: rec?.avatar_url ? { src: rec.avatar_url } : undefined,
        })}
      >
        <FormTab label="Profile">
          <Stack spacing={2}>
            <TextInput source="handle" validate={validateHandle} />
            <TextInput source="realname" />
            <AutocompleteInput
              source="pronouns"
              choices={pronounChoices}
              onCreate={(filter) => {
                const newValue = (filter ?? "").trim();
                if (!newValue) return undefined;
                setExtraPronouns((prev) =>
                  prev.includes(newValue) ? prev : [...prev, newValue],
                );
                return { id: newValue, name: newValue };
              }}
              autoSelect
            />
            <AutocompleteArrayInput
              source="languages"
              choices={languageChoices}
              onCreate={(filter) => {
                const newValue = (filter ?? "").trim().toLowerCase();
                if (newValue.length !== 2) return undefined;
                setExtraLanguages((prev) =>
                  prev.includes(newValue) ? prev : [...prev, newValue],
                );
                return { id: newValue, name: newValue };
              }}
              translateChoice={false}
              autoSelect
            />
            <NumberInput
              source="first_year_as_organizer"
              helperText="Year of first participation as organizer for this event"
              validate={(value) => {
                if (value == null || value === "") return undefined;
                const n = Number(value);
                const max = new Date().getFullYear() + 1;
                if (n < 1980 || n > max)
                  return `Must be between 1980 and ${max}`;
                return undefined;
              }}
            />
          </Stack>
        </FormTab>

        <FormTab label="Contact">
          <Stack spacing={2}>
            <TextInput source="email" type="email" validate={validateEmail} />
            <TextInput source="phone" />
            <TextInput
              source="slack_handle"
              helperText={
                <Box
                  component="span"
                  sx={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 0.5,
                    flexWrap: "wrap",
                  }}
                >
                  Click on
                  <Link
                    href="https://evoke-eu.slack.com/account/profile"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    your profile
                  </Link>
                  , click the three dots button
                  <MoreVertIcon
                    fontSize="inherit"
                    sx={{
                      border: 1,
                      borderColor: "divider",
                      borderRadius: 1,
                      p: 0.25,
                      bgcolor: "action.hover",
                    }}
                  />
                  and choose &quot;Copy display name&quot;.
                </Box>
              }
            />
            <TextInput
              source="slack_profile_url"
              validate={validateSlackProfileUrl}
              helperText={
                <Box
                  component="span"
                  sx={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 0.5,
                    flexWrap: "wrap",
                  }}
                >
                  Click on
                  <Link
                    href="https://evoke-eu.slack.com/account/profile"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    your profile
                  </Link>
                  , click the three dots button
                  <MoreVertIcon
                    fontSize="inherit"
                    sx={{
                      border: 1,
                      borderColor: "divider",
                      borderRadius: 1,
                      p: 0.25,
                      bgcolor: "action.hover",
                    }}
                  />
                  and choose &quot;Copy link to profile&quot;.
                </Box>
              }
            />
            <TextInput
              source="discord_handle"
              label="Discord username"
              helperText="Your unique Discord username, as shown below your display name in your profile."
            />
            <TextInput
              source="discord_user_id"
              label="Discord user ID"
              validate={validateDiscordUserId}
              helperText={`In Discord, enable Developer Mode (User Settings → Advanced), then click your avatar and choose "Copy User ID".`}
            />
            <TextInput
              source="mediawiki_profile_url"
              helperText="MediaWiki profile URL"
              validate={validateHttpUrl}
            />
            <DemozooScenerInput />
          </Stack>
        </FormTab>

        <FormTab label="Avatar">
          <Stack spacing={2}>
            <AvatarCropInput source="media_upload" />
          </Stack>
        </FormTab>

        {activeYear && record?.id && (
          <FormTab label="Participation" path={PARTICIPATION_TAB_PATH}>
            <ParticipationSection
              organizerId={record.id}
              activeYear={activeYear}
            />
            {record.id === identity?.id && <CalendarLinkSection />}
          </FormTab>
        )}
      </TabbedForm>
    </>
  );
};

const OrganizerEdit = () => (
  <Edit redirect={false} mutationMode="pessimistic">
    <OrganizerEditForm />
  </Edit>
);

export default OrganizerEdit;
