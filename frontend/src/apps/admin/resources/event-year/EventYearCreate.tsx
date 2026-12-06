import { Create, SimpleForm } from "react-admin";
import { EventYearInputs } from "./EventYearInputs";

const EventYearCreate = () => (
  <Create redirect="list">
    <SimpleForm>
      <EventYearInputs />
    </SimpleForm>
  </Create>
);

export default EventYearCreate;
