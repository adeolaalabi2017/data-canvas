export const ident = (name: string) => `"${name.replaceAll('"', '""')}"`;
export const lit = (value: string) => `'${value.replaceAll("'", "''")}'`;
export const ROW_ID = '__rid';
