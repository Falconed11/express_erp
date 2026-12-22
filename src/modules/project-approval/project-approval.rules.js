const APPROVAL_RANK = {
  "head-sales": 1,
  owner: 2,
  super: 2,
};

const isBelow = (item, threshold) => {
  const price = item.hargakustom ?? item.harga;
  const normalizedPrice = Number(price);
  const normalizedThreshold = Number(threshold);
  return (
    price != null &&
    threshold != null &&
    Number.isFinite(normalizedPrice) &&
    Number.isFinite(normalizedThreshold) &&
    normalizedPrice < normalizedThreshold
  );
};

export const getRequiredApprovalLevel = (items = []) => {
  if (items.some((item) => isBelow(item, item.hargabatas))) {
    return "owner";
  }
  if (items.some((item) => isBelow(item, item.hargajual))) {
    return "head-sales";
  }
  return null;
};

export const summarizeDiscountedPriceRows = (rows = []) => {
  const sections = new Map();
  const references = [
    ["hargajual", "saleReferenceTotal"],
    ["hargabatas", "boundaryReferenceTotal"],
    ["hargamodal", "modalCostTotal"],
  ];

  for (const row of rows) {
    const itemQuantity = Number(row.item_quantity);
    const compositeQuantity = Number(row.composite_quantity ?? 1);
    const quantity = itemQuantity * compositeQuantity;
    const price = Number(row.hargakustom ?? row.harga);
    if (
      !Number.isFinite(quantity) ||
      quantity < 0 ||
      !Number.isFinite(price)
    ) {
      throw new Error("Data harga penawaran tidak valid untuk persetujuan.");
    }

    const sectionKey = Number(row.instalasi);
    let totals = sections.get(sectionKey);
    if (!totals) {
      totals = {
        instalasi: sectionKey,
        quoteTotal: 0,
        saleReferenceTotal: 0,
        boundaryReferenceTotal: 0,
        modalCostTotal: 0,
        completeReferences: {
          saleReferenceTotal: true,
          boundaryReferenceTotal: true,
          modalCostTotal: true,
        },
      };
      sections.set(sectionKey, totals);
    }
    totals.quoteTotal += quantity * price;

    for (const [source, target] of references) {
      const value = row[source];
      if (value == null || value === "" || !Number.isFinite(Number(value))) {
        totals.completeReferences[target] = false;
        continue;
      }
      totals[target] += quantity * Number(value);
    }
  }

  return [...sections.values()].map((totals) => ({
    instalasi: totals.instalasi,
    quoteTotal: totals.quoteTotal,
    saleReferenceTotal: totals.completeReferences.saleReferenceTotal
      ? totals.saleReferenceTotal
      : null,
    boundaryReferenceTotal: totals.completeReferences.boundaryReferenceTotal
      ? totals.boundaryReferenceTotal
      : null,
    modalCostTotal: totals.completeReferences.modalCostTotal
      ? totals.modalCostTotal
      : null,
  }));
};

const higherApprovalLevel = (first, second) => {
  if ((APPROVAL_RANK[first] ?? 0) >= (APPROVAL_RANK[second] ?? 0)) {
    return first ?? second ?? null;
  }
  return second ?? null;
};

export const getRequiredApprovalLevelWithDiscounts = (
  items = [],
  discountedSections = [],
  discountedTotals = [],
) => {
  const discountedSectionIds = new Set(
    discountedSections
      .filter(({ discount }) => Number(discount) > 0)
      .map(({ instalasi }) => Number(instalasi)),
  );
  const unchangedSectionLevel = getRequiredApprovalLevel(
    items.filter(
      (item) => !discountedSectionIds.has(Number(item.instalasi)),
    ),
  );
  let requiredLevel = unchangedSectionLevel;

  for (const section of discountedSections) {
    if (!(Number(section.discount) > 0)) continue;
    const totals = discountedTotals.find(
      (item) => Number(item.instalasi) === Number(section.instalasi),
    );
    if (!totals) continue;

    const netTotal = Number(totals.quoteTotal) - Number(section.discount);
    if (!Number.isFinite(netTotal)) {
      throw new Error("Total penawaran setelah diskon tidak valid.");
    }
    const below = (threshold) =>
      threshold != null &&
      Number.isFinite(Number(threshold)) &&
      netTotal < Number(threshold);
    const sectionLevel =
      below(totals.boundaryReferenceTotal) || below(totals.modalCostTotal)
        ? "owner"
        : below(totals.saleReferenceTotal)
          ? "head-sales"
          : null;
    requiredLevel = higherApprovalLevel(requiredLevel, sectionLevel);
  }

  return requiredLevel;
};

export const isApprovalSufficient = (requiredLevel, approvedLevel) => {
  if (!requiredLevel) return true;
  return (
    (APPROVAL_RANK[approvedLevel] ?? 0) >=
    (APPROVAL_RANK[requiredLevel] ?? Infinity)
  );
};

export const canApprove = (requiredLevel, role) =>
  (APPROVAL_RANK[role] ?? 0) >= (APPROVAL_RANK[requiredLevel] ?? Infinity);

export const isAllowedApprovalLevelSelection = (
  requiredLevel,
  selectedLevel,
  role,
) =>
  selectedLevel === requiredLevel ||
  (requiredLevel === "head-sales" &&
    selectedLevel === "owner" &&
    ["owner", "super"].includes(role));

export const canCancelApproval = (approval, user) => {
  if (approval?.approvedLevel === "owner") {
    return user?.peran === "super";
  }
  return (
    (approval?.approvedBy != null &&
      String(approval.approvedBy) === String(user?.id_karyawan)) ||
    canApprove(approval?.approvedLevel, user?.peran)
  );
};
