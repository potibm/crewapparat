import { Edit, SimpleForm } from "react-admin";
import { EventYearInputs } from "./EventYearInputs";

const EventYearEdit = () => (
  <Edit redirect="list">
    <SimpleForm>
      <EventYearInputs isEdit />
    </SimpleForm>
  </Edit>
);

export default EventYearEdit;
