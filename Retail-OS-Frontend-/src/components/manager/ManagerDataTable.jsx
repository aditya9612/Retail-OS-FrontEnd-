import React from 'react';
import { DataTable } from '../ui';

/**
 * Adapter preserving ManagerDataTable API while delegating rendering & Invoice-style
 * 3-zone pagination to the shared Retail OS ui/DataTable component.
 */
const ManagerDataTable = ({
    emptyText = 'No records found for this branch.',
    ...props
}) => (
    <DataTable
        emptyText={emptyText}
        itemLabel="records"
        {...props}
    />
);

export default ManagerDataTable;
