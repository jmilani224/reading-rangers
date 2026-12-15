// Rows whose school_id the database fills in. A trigger (private.set_school_from_class /
// set_school_from_event, #4 migration) copies school_id from the class or event, and the column
// grants do not let the browser send it, so a client can never choose the school (rule 4). The
// generated types still list school_id as required because the column is NOT NULL; this is the
// one place that bridges the two.
export function schoolFilledByDatabase<Row extends { school_id: string }>(row: Omit<Row, 'school_id'>): Row {
  return row as Row
}
