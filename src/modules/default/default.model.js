import db from "../../config/db.js";
import { AUDIT_FIELDS } from "../../utils/const.js";

export const generateDefaultCRUDModel = (
  tableName,
  allowedFieldsForCreate,
  allowedFieldsForUpdate,
  {
    allowNoUpdate = false,
    generateCustomJoin,
    customSelect,
    filterAliases = {},
    prepareData = (data) => data,
    customModel = {},
    generateOrderBy = () => "",
    generateAllowedSortFields = null,
    validFilterColumns = [],
    generateCustomFilter = null,
    customGetAll = null,
    _handleServiceOptions = () => {},
  },
) => {
  function buildSqlQuery({
    tableName,
    filterSql,
    isPagination,
    orderBySql = null,
  }) {
    const queryCountTotal = isPagination ? "COUNT(*) OVER () total," : "";
    const orderByClause =
      orderBySql !== null ? orderBySql : generateOrderBy("main");
    const selectExpressions = Array.isArray(customSelect)
      ? customSelect.filter(Boolean)
      : customSelect
        ? [customSelect]
        : [];
    const customSelectSql = selectExpressions.length
      ? `, ${selectExpressions.join(", ")}`
      : "";
    return `SELECT main.*, ${queryCountTotal} cb.nama created_by, ub.nama updated_by
      ${customSelectSql}
      FROM ${tableName} main
      left join karyawan cb on cb.id=main.created_by
      left join karyawan ub on ub.id=main.updated_by
      ${generateCustomJoin ? generateCustomJoin("main") : ""}
      WHERE 1=1 ${filterSql}
      ${orderByClause}
      ${isPagination ? " LIMIT ? OFFSET ?" : ""}`;
  }
  return {
    async create(data, conn = db) {
      const preparedData = prepareData(data);
      // 1. Filter to get the pairs [key, value]
      const filteredEntries = Object.entries(preparedData).filter(
        ([key, value]) => {
          const isAllowedKey = allowedFieldsForCreate.includes(key);

          // Use a stricter check: allow anything that isn't null, undefined, or an empty string
          const hasValue =
            value !== null && value !== undefined && value !== "";

          return isAllowedKey && hasValue;
        },
      );

      // 2. Extract keys and values from the filtered entries
      const fieldNames = filteredEntries.map(([key]) => "`" + key + "`");
      const values = filteredEntries.map(([_, value]) => value);

      // 3. Create the placeholders based on the count of filtered items
      const placeholders = fieldNames.map(() => "?").join(", ");

      const sql = `INSERT INTO ${tableName} (${fieldNames.join(", ")}) VALUES (${placeholders})`;
      // console.log("Executing SQL Query:", sql);
      const [result] = await conn.execute(sql, values);
      return result;
    },
    async getAll({ limit, offset, sort, ...filters }, conn = db) {
      if (customGetAll && filters.group_jurnal) {
        const { group_jurnal: _group_jurnal, ...customFilters } = filters;
        return customGetAll({ limit, offset, sort, ...customFilters }, conn);
      }
      // console.log("Filters received:", filters);
      const { from, to, ...otherFilters } = filters;
      const isPagination = limit && offset;

      // Parse and validate sort parameter
      let orderBySql = null;
      if (sort && generateAllowedSortFields) {
        const allowedSortFields = generateAllowedSortFields("main");
        const sortFields = sort.split(",").map((s) => s.trim());
        const orderByParts = [];

        for (const sortItem of sortFields) {
          let sortField = sortItem;
          let sortDirection = "ASC";

          // Check if sort starts with '-' for DESC
          if (sortItem.startsWith("-")) {
            sortField = sortItem.substring(1);
            sortDirection = "DESC";
          }

          // Validate sort field
          if (allowedSortFields[sortField]) {
            const columnPath = allowedSortFields[sortField];
            orderByParts.push(`${columnPath} ${sortDirection}`);
          }
        }

        orderByParts.push("main.id desc");

        if (orderByParts.length > 0) {
          orderBySql = `ORDER BY ${orderByParts.join(", ")}`;
        }
      }

      // Filter otherFilters to only include valid columns on the main table
      const validFilters = {};
      for (const key of Object.keys(otherFilters)) {
        const effectiveKey = filterAliases[key] || key;
        // Only include filters that are valid columns (if not explicitly prefixed with table name)
        if (!effectiveKey.includes(".") && validFilterColumns.length > 0) {
          if (validFilterColumns.includes(effectiveKey)) {
            validFilters[key] = otherFilters[key];
          }
        } else if (effectiveKey.includes(".")) {
          const allowedAliasedColumns = Object.values(filterAliases);
          if (
            allowedAliasedColumns.includes(effectiveKey) ||
            validFilterColumns.includes(effectiveKey)
          ) {
            validFilters[key] = otherFilters[key];
          }
        } else if (validFilterColumns.length === 0) {
          // If no validFilterColumns specified, allow all (backward compatibility)
          validFilters[key] = otherFilters[key];
        }
      }

      // console.log(validFilters);

      /**
       * Builds SQL filter conditions and their corresponding values for use in a WHERE clause.
       * Handles simple equality, IN clauses for arrays, advanced objects with custom table/column/values,
       * and supports custom SQL operators if provided in the filter value as { value, operator } or { values, operator }.
       *
       * @param {Object} otherFilters - Key-value pairs representing filters to apply.
       * @param {Object} filterAliases - Optional mapping of filter keys to actual database column names.
       * @returns {{ filterSqlParts: string[], filterValues: any[] }}
       *   filterSqlParts: Array of SQL filter strings (e.g., 'AND main.name = ?').
       *   filterValues: Array of values to bind to the SQL statement.
       *
       * Supported filter value formats:
       *   - primitive: value (uses '=')
       *   - array: [v1, v2] (uses IN)
       *   - object: { value, operator } (e.g., { value: 5, operator: '>' })
       *   - object: { values, operator, table, column } (e.g., { values: [1,2], operator: 'NOT IN', table: 't', column: 'id' })
       */
      function buildFilterSqlAndValues(otherFilters, filterAliases) {
        const filterSqlParts = [];
        const filterValues = [];
        const allowedOperators = new Map([
          ["=", "="],
          ["!=", "!="],
          ["<>", "<>"],
          [">", ">"],
          [">=", ">="],
          ["<", "<"],
          ["<=", "<="],
          ["like", "LIKE"],
          ["in", "IN"],
          ["not in", "NOT IN"],
        ]);
        for (const key of Object.keys(otherFilters)) {
          const rawValue = otherFilters[key];
          const effectiveKey = filterAliases[key] || key;
          let table = "main";
          let column = effectiveKey;
          if (effectiveKey.includes(".")) {
            const parts = effectiveKey.split(".");
            if (
              parts.length !== 2 ||
              !/^[A-Za-z_][A-Za-z0-9_]*$/.test(parts[0]) ||
              !/^[A-Za-z_][A-Za-z0-9_]*$/.test(parts[1])
            ) {
              throw new Error("Filter column is not valid.");
            }
            table = parts[0];
            column = parts[1];
          } else if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(column)) {
            throw new Error("Filter column is not valid.");
          }

          // Support custom operator and value/values
          if (Array.isArray(rawValue)) {
            const hasNullValue = rawValue.some(
              (value) => value === null || value === undefined,
            );
            const nonNullValues = rawValue.filter(
              (value) => value !== null && value !== undefined,
            );

            if (hasNullValue && nonNullValues.length === 0) {
              filterSqlParts.push(`AND ${table}.${column} IS NULL`);
            } else if (hasNullValue) {
              const placeholders = nonNullValues.map(() => "?").join(", ");
              filterSqlParts.push(
                `AND (${table}.${column} IN (${placeholders}) OR ${table}.${column} IS NULL)`,
              );
              filterValues.push(...nonNullValues);
            } else {
              const placeholders = rawValue.map(() => "?").join(", ");
              filterSqlParts.push(
                `AND ${table}.${column} IN (${placeholders})`,
              );
              filterValues.push(...rawValue);
            }
          } else if (
            typeof rawValue === "object" &&
            rawValue !== null &&
            (Array.isArray(rawValue.values) ||
              Object.prototype.hasOwnProperty.call(rawValue, "value"))
          ) {
            // If the filter value is an object with a 'values' array or a 'value' property
            const objTable = table;
            const objColumn = column;
            const operatorKey = (
              rawValue.operator ||
              (Array.isArray(rawValue.values) ? "IN" : "=")
            ).toString().trim().toLowerCase();
            const operator = allowedOperators.get(operatorKey);
            if (!operator) {
              throw new Error("Filter operator is not supported.");
            }
            if (Array.isArray(rawValue.values)) {
              const hasNullValue = rawValue.values.some(
                (value) => value === null || value === undefined,
              );
              const nonNullValues = rawValue.values.filter(
                (value) => value !== null && value !== undefined,
              );

              if (hasNullValue && nonNullValues.length === 0) {
                filterSqlParts.push(`AND ${objTable}.${objColumn} IS NULL`);
              } else if (hasNullValue) {
                const placeholders = nonNullValues.map(() => "?").join(", ");
                filterSqlParts.push(
                  `AND (${objTable}.${objColumn} ${operator} (${placeholders}) OR ${objTable}.${objColumn} IS NULL)`,
                );
                filterValues.push(...nonNullValues);
              } else {
                const placeholders = rawValue.values.map(() => "?").join(", ");
                filterSqlParts.push(
                  `AND ${objTable}.${objColumn} ${operator} (${placeholders})`,
                );
                filterValues.push(...rawValue.values);
              }
            } else {
              filterSqlParts.push(`AND ${objTable}.${objColumn} ${operator} ?`);
              filterValues.push(rawValue.value);
            }
          } else {
            // Otherwise, use simple equality
            filterSqlParts.push(`AND ${table}.${column} = ?`);
            filterValues.push(rawValue);
          }
        }
        return { filterSqlParts, filterValues };
      }

      function addDateFilters(filterSqlParts, filterValues, from, to) {
        if (from) {
          filterSqlParts.push(`AND j.tanggal >= ?`);
          filterValues.push(from);
        }
        if (to) {
          filterSqlParts.push(`AND j.tanggal <= ?`);
          filterValues.push(to);
        }
      }

      // Build filter SQL and values
      const { filterSqlParts, filterValues } = buildFilterSqlAndValues(
        validFilters,
        filterAliases,
      );
      if (generateCustomFilter) {
        const customFilter = generateCustomFilter(filters);
        if (customFilter) {
          filterSqlParts.push(customFilter.sql || "");
          filterValues.push(...(customFilter.values || []));
        }
      }
      addDateFilters(filterSqlParts, filterValues, from, to);
      const filterSql = filterSqlParts.join(" ");

      // Build the main SQL query
      const sql = buildSqlQuery({
        tableName,
        filterSql,
        isPagination,
        orderBySql,
      });

      const params = [
        ...filterValues,
        ...(isPagination ? [limit, offset] : []),
      ];

      // console.log("start");
      // console.log(sql);
      // console.log(params);
      // console.log("end");

      // Execute the query
      const [rows] = await conn.execute(sql, params);

      return rows;
    },
    async getById(id, conn = db) {
      const sql = buildSqlQuery({
        tableName,
        filterSql: "AND main.id = ?",
      });
      const [rows] = await conn.execute(sql, [id]);
      return rows[0];
    },
    async patch(id, data, conn = db) {
      const preparedData = prepareData(data);
      const fields = [];
      const values = [];
      for (const key in preparedData) {
        if (allowedFieldsForUpdate.includes(key)) {
          fields.push(`\`${key}\` = ?`);
          values.push(preparedData[key]);
        }
      }
      if (!allowNoUpdate && fields.length === 0) {
        throw new Error(`No fields to update for Table ${tableName}`);
      }

      const sql = `
        UPDATE ${tableName}
        SET ${fields.join(", ")}
        WHERE id = ?
      `;

      values.push(id);
      console.log(values);
      const [result] = await conn.execute(sql, values);
      return result;
    },
    async destroy(id, conn = db) {
      const sql = `DELETE FROM ${tableName} WHERE id = ?`;
      const [result] = await conn.execute(sql, [id]);
      return result;
    },
    ...customModel,
  };
};

const standardAllowedFieldsForCreate = ["nama", "created_by", ...AUDIT_FIELDS];
const standardAllowedFieldsForUpdate = ["nama", ...AUDIT_FIELDS];

/**
 * Generates a standard model object for database operations.
 * * @param {string} tableName - The name of the database table.
 * @param {string[]} extraAllowedFieldsForCreate - An array of strings representing the permitted extra column names.
 * @param {string[]} extraAllowedFieldsForUpdate - An array of strings representing the permitted extra column names.
 * @param {string[]} validFilterColumns - An array of valid columns that can be used in filters. Defaults to standard and extra fields.
 */
export const generateStandardCRUDModel = ({
  tableName,
  extraAllowedFieldsForCreate = [],
  extraAllowedFieldsForUpdate = [],
  validFilterColumns = [],
  filterAliases = {},
  ...rest
}) => {
  const resolvedValidFilterColumns =
    validFilterColumns.length > 0
      ? validFilterColumns
      : [
          "id",
          ...standardAllowedFieldsForCreate,
          ...extraAllowedFieldsForCreate,
        ];

  return generateDefaultCRUDModel(
    tableName,
    [...standardAllowedFieldsForCreate, ...extraAllowedFieldsForCreate],
    [...standardAllowedFieldsForUpdate, ...extraAllowedFieldsForUpdate],
    { filterAliases, validFilterColumns: resolvedValidFilterColumns, ...rest },
  );
};
