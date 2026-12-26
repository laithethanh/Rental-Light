import { QueryTypes } from 'sequelize';
import { sequelize } from '../models';

interface EnumColumnRow {
  tableName: string;
  columnName: string;
  columnType: string;
}

interface ValueRow {
  value: string | null;
}

export interface CoverageGap {
  table: string;
  column: string;
  missing: string[];
}

const parseEnumValues = (columnType: string): string[] => {
  const match = /^enum\((.*)\)$/i.exec(columnType);

  if (match === null) {
    return [];
  }

  return (match[1] as string)
    .slice(1, -1)
    .split("','")
    .map((value) => value.replace(/''/g, "'"));
};

const OPTIONAL_ENUM_COLUMNS = new Set([
  // NULL nghĩa là gói áp dụng cho mọi loại tin, không cần phủ hết từng category.
  'listing_packages.category',
]);

export const verifyEnumCoverage = async (): Promise<CoverageGap[]> => {
  const columns = await sequelize.query<EnumColumnRow>(
    `SELECT TABLE_NAME AS tableName, COLUMN_NAME AS columnName, COLUMN_TYPE AS columnType
       FROM information_schema.columns
      WHERE table_schema = DATABASE() AND data_type = 'enum'
      ORDER BY TABLE_NAME, ORDINAL_POSITION`,
    { type: QueryTypes.SELECT },
  );

  const gaps: CoverageGap[] = [];

  for (const column of columns) {
    if (OPTIONAL_ENUM_COLUMNS.has(`${column.tableName}.${column.columnName}`)) {
      continue;
    }

    const expected = parseEnumValues(column.columnType);

    if (expected.length === 0) {
      continue;
    }

    const rows = await sequelize.query<ValueRow>(
      `SELECT DISTINCT \`${column.columnName}\` AS value
         FROM \`${column.tableName}\`
        WHERE \`${column.columnName}\` IS NOT NULL`,
      { type: QueryTypes.SELECT },
    );
    const actual = new Set(rows.map((row) => row.value).filter((value): value is string => value !== null));
    const missing = expected.filter((value) => !actual.has(value));

    if (missing.length > 0) {
      gaps.push({
        table: column.tableName,
        column: column.columnName,
        missing,
      });
    }
  }

  return gaps;
};
