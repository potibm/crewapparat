import {
  BooleanInput,
  TextInput,
  required,
  useRecordContext,
} from "react-admin";
import type { EventYearRecord } from "./eventYear.types";

const validateYear = [
  required(),
  (value: string) =>
    /^\d{4}$/.test(value ?? "")
      ? undefined
      : "Enter a four-digit year, e.g. 2027",
];

interface EventYearInputsProps {
  isEdit?: boolean;
}

export const EventYearInputs = ({ isEdit = false }: EventYearInputsProps) => {
  const record = useRecordContext<EventYearRecord>();
  const isActive = isEdit && record?.is_active === true;

  return (
    <>
      <TextInput
        source="year"
        disabled={isEdit}
        validate={validateYear}
        helperText={
          isEdit ? "The year cannot be changed after creation." : undefined
        }
      />
      {isEdit && (
        <BooleanInput
          source="is_active"
          label="Active"
          disabled={isActive}
          helperText={
            isActive
              ? "This year is active. Activate another year to deactivate it."
              : "Activating this year deactivates the previously active one."
          }
        />
      )}
    </>
  );
};
