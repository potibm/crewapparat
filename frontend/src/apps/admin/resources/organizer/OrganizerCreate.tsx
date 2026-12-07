import { Create, SimpleForm, TextInput } from "react-admin";
import { validateEmail, validateHandle } from "./organizerValidation";

// Creating an organizer only needs what identifies them. Everything else is
// filled in on the edit page, which opens right after saving.
const OrganizerCreate = () => (
  <Create redirect="edit">
    <SimpleForm>
      <TextInput source="handle" validate={validateHandle} />
      <TextInput
        source="email"
        type="email"
        validate={validateEmail}
        helperText="Must be unique. More details can be added after saving."
      />
    </SimpleForm>
  </Create>
);

export default OrganizerCreate;
