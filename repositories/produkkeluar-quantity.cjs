function parseLocalizedQuantity(value, fieldName = "Jumlah") {
  if (typeof value === "number") {
    if (!Number.isFinite(value))
      throw new Error(`${fieldName} tidak valid.`);
    return value;
  }

  const rawValue = String(value ?? "").trim();
  if (rawValue === "") return 0;

  const hasDecimalComma = rawValue.includes(",");
  const validFormat = hasDecimalComma
    ? /^[+-]?(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d+)?$/.test(rawValue)
    : /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(rawValue);
  if (!validFormat) throw new Error(`${fieldName} tidak valid.`);

  const normalized = hasDecimalComma
    ? rawValue.replace(/\./g, "").replace(",", ".")
    : rawValue;
  const quantity = Number(normalized);
  if (!Number.isFinite(quantity))
    throw new Error(`${fieldName} tidak valid.`);
  return quantity;
}

function hasExcessFractionDigits(value, maximumDigits = 2) {
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return false;
    return Number(value.toFixed(maximumDigits)) !== value;
  }

  const rawValue = String(value ?? "").trim();
  const separator = rawValue.includes(",") ? "," : ".";
  const separatorIndex = rawValue.lastIndexOf(separator);
  return (
    separatorIndex >= 0 &&
    rawValue.length - separatorIndex - 1 > maximumDigits
  );
}

module.exports = { hasExcessFractionDigits, parseLocalizedQuantity };
