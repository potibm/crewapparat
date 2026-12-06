import {
  List,
  DataTable,
  TextInput,
  EditButton,
  DeleteButton,
  usePermissions,
  TopToolbar,
  ExportButton,
} from "react-admin";
import { Chip } from "@mui/material";

const eventYearFilters = [
  <TextInput key="q" source="q" label="Search" alwaysOn />,
];

const EventYearList = () => {
  const { permissions } = usePermissions();
  const isAdmin = Array.isArray(permissions) && permissions.includes("admin");

  return (
    <List
      filters={eventYearFilters}
      actions={
        isAdmin ? undefined : (
          <TopToolbar>
            <ExportButton />
          </TopToolbar>
        )
      }
    >
      <DataTable bulkActionButtons={false} rowClick={isAdmin ? "edit" : false}>
        <DataTable.Col source="year" />
        <DataTable.Col
          source="is_active"
          label="Active"
          render={(record: { is_active?: boolean }) =>
            record.is_active ? (
              <Chip label="Active" size="small" color="success" />
            ) : (
              <Chip label="Inactive" size="small" variant="outlined" />
            )
          }
        />
        <DataTable.Col>
          {isAdmin && <EditButton />}
          {isAdmin && (
            <DeleteButton
              confirmTitle="Delete event year"
              confirmContent="Are you sure you want to delete this event year? All participations for it will be removed."
            />
          )}
        </DataTable.Col>
      </DataTable>
    </List>
  );
};

export default EventYearList;
