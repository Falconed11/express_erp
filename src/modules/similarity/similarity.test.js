import assert from "node:assert/strict";
import test from "node:test";
import {
  compareObject,
  getSimilaritySortedPage,
  rankCandidates,
  textSimilarity as _textSimilarity,
  normalize as _normalize,
} from "./similarity.service.js";

const existing = {
  nama: "Coca Cola Zero 330ml",
  merek: "Coca Cola",
  id_kustom: "CCZ330",
  tipe: "soft drink",
};

test("exact same product", () => {
  assert.ok(compareObject(existing, existing) >= 85);
});

test("different casing", () => {
  assert.ok(
    compareObject(
      {
        nama: "APPLE IPHONE",
        merek: "Apple",
        id_kustom: "IPH15P256",
        tipe: "Smartphone",
      },
      {
        nama: "apple iphone",
        merek: "Apple",
        id_kustom: "IPH15P256",
        tipe: "Smartphone",
      },
    ) >= 85,
  );
});

test("punctuation differences", () => {
  assert.ok(
    compareObject(
      {
        nama: "iPhone-15 Pro Max!",
        merek: "Apple",
        id_kustom: "IPH15PM",
        tipe: "Smartphone",
      },
      {
        nama: "iPhone 15 Pro Max",
        merek: "Apple",
        id_kustom: "IPH15PM",
        tipe: "Smartphone",
      },
    ) >= 85,
  );
});

test("flipped word order", () => {
  assert.ok(
    compareObject(
      {
        nama: "iPhone 15 Pro Apple",
        merek: "Apple",
        id_kustom: "IPH15P",
        tipe: "Smartphone",
      },
      {
        nama: "Apple iPhone 15 Pro",
        merek: "Apple",
        id_kustom: "IPH15P",
        tipe: "Smartphone",
      },
    ) >= 85,
  );
});

test("extra words", () => {
  assert.ok(
    compareObject(
      {
        nama: "Apple iPhone 15 Pro 256GB",
        merek: "Apple",
        id_kustom: "IPH15P256",
        tipe: "Smartphone",
      },
      {
        nama: "Apple iPhone 15 Pro",
        merek: "Apple",
        id_kustom: "IPH15P",
        tipe: "Smartphone",
      },
    ) >= 70,
  );
});

test("missing words", () => {
  assert.ok(
    compareObject(
      {
        nama: "Apple iPhone 15 Pro Max",
        merek: "Apple",
        id_kustom: "IPH15PM",
        tipe: "Smartphone",
      },
      {
        nama: "Apple iPhone 15 Pro",
        merek: "Apple",
        id_kustom: "IPH15P",
        tipe: "Smartphone",
      },
    ) >= 60,
  );
});

test("minor typo", () => {
  assert.ok(
    compareObject(
      {
        nama: "Coca Colaa Zero 330ml",
        merek: "Coca Cola",
        id_kustom: "CCZ330",
        tipe: "soft drink",
      },
      existing,
    ) >= 80,
  );
});

test("unrelated products", () => {
  assert.ok(
    compareObject(
      {
        nama: "Rice Cooker",
        merek: "Panasonic",
        id_kustom: "RC1",
        tipe: "home appliance",
      },
      existing,
    ) < 50,
  );
});

test("substring false positives", () => {
  assert.ok(
    compareObject(
      { nama: "processor", merek: "", id_kustom: "", tipe: "" },
      { nama: "pro", merek: "", id_kustom: "", tipe: "" },
    ) < 50,
  );
});

test("same merek", () => {
  assert.ok(
    compareObject(
      { nama: "Apple iPhone 15 Pro", merek: "Apple", id_kustom: "", tipe: "" },
      { nama: "Apple Watch 10", merek: "Apple", id_kustom: "", tipe: "" },
    ) >= 50,
  );
});

test("different merek", () => {
  assert.ok(
    compareObject(
      { nama: "Apple iPhone 15 Pro", merek: "Apple", id_kustom: "", tipe: "" },
      { nama: "Samsung Galaxy S25", merek: "Samsung", id_kustom: "", tipe: "" },
    ) < 50,
  );
});

test("same id_kustom", () => {
  assert.ok(
    compareObject(
      {
        nama: "iPhone 15 Pro",
        merek: "Apple",
        id_kustom: "IPH15P",
        tipe: "Smartphone",
      },
      {
        nama: "Apple iPhone 15 Pro",
        merek: "Apple",
        id_kustom: "IPH15P",
        tipe: "Smartphone",
      },
    ) >= 85,
  );
});

test("different id_kustom", () => {
  assert.ok(
    compareObject(
      {
        nama: "iPhone 15 Pro",
        merek: "Apple",
        id_kustom: "IPH15P",
        tipe: "Smartphone",
      },
      {
        nama: "iPhone 15 Pro",
        merek: "Apple",
        id_kustom: "IPH15PM",
        tipe: "Smartphone",
      },
    ) >= 40,
  );
});

test("same tipe", () => {
  assert.ok(
    compareObject(
      {
        nama: "Coca Cola Zero",
        merek: "Coca Cola",
        id_kustom: "CCZ",
        tipe: "soft drink",
      },
      {
        nama: "Coca Cola Original",
        merek: "Coca Cola",
        id_kustom: "CCO",
        tipe: "soft drink",
      },
    ) >= 70,
  );
});

test("multiple candidates ranked correctly", () => {
  const candidates = rankCandidates(
    [
      { nama: "ampli", merek: "", id_kustom: "", tipe: "" },
      { nama: "baru ampli", merek: "", id_kustom: "", tipe: "" },
    ],
    { nama: "ampli baru abc", merek: "", id_kustom: "", tipe: "" },
    undefined,
    8,
  );

  assert.deepEqual(
    candidates.map((candidate) => candidate.nama),
    ["baru ampli", "ampli"],
  );
});

test("sorts all candidates before pagination and retains zero-score matches", () => {
  const products = [
    { id: 1, nama: "unrelated", merek: "", id_kustom: "", tipe: "" },
    { id: 2, nama: "ampli", merek: "", id_kustom: "", tipe: "" },
    { id: 3, nama: "baru ampli", merek: "", id_kustom: "", tipe: "" },
    {
      id: 4,
      nama: "notes only",
      merek: "",
      id_kustom: "",
      tipe: "",
      keterangan: "ampli",
    },
    {
      id: 5,
      nama: "vendor only",
      merek: "",
      id_kustom: "",
      tipe: "",
      nmain_vendor: "ampli",
    },
  ];
  const input = { nama: "ampli baru abc", merek: "", id_kustom: "", tipe: "" };
  const firstPage = getSimilaritySortedPage(products, input, 1, 2);
  const secondPage = getSimilaritySortedPage(products, input, 2, 2);
  const thirdPage = getSimilaritySortedPage(products, input, 3, 2);

  assert.deepEqual(
    firstPage.map((candidate) => candidate.id),
    [3, 2],
  );
  assert.deepEqual(
    secondPage.map((candidate) => candidate.id),
    [1, 4],
  );
  assert.deepEqual(
    thirdPage.map((candidate) => candidate.id),
    [5],
  );
});

test("matching brand improves a product search rank across name and brand", () => {
  const ranked = getSimilaritySortedPage(
    [
      {
        id: 1,
        nama: "mention 2mp",
        nmerek: "Dahua",
        id_kustom: "",
        tipe: "",
      },
      {
        id: 2,
        nama: "mention 2mp",
        nmerek: "Hikvision",
        id_kustom: "",
        tipe: "",
      },
    ],
    { nama: "Hikvision 2mp" },
    1,
    10,
  );

  assert.deepEqual(
    ranked.map((product) => product.id),
    [2, 1],
  );
});

test("threshold filtering", () => {
  const candidates = rankCandidates(
    [
      {
        nama: "Coca Cola Zero 330ml",
        merek: "Coca Cola",
        id_kustom: "CCZ330",
        tipe: "soft drink",
      },
      {
        nama: "Rice Cooker",
        merek: "Panasonic",
        id_kustom: "RC1",
        tipe: "home appliance",
      },
    ],
    {
      nama: "Coca Cola Zero 330ml",
      merek: "Coca Cola",
      id_kustom: "CCZ330",
      tipe: "soft drink",
    },
    undefined,
    8,
  );

  assert.equal(candidates.length, 1);
});

test("result limit", () => {
  const candidates = rankCandidates(
    [
      {
        nama: "Apple iPhone 15 Pro",
        merek: "Apple",
        id_kustom: "IPH15P",
        tipe: "Smartphone",
      },
      {
        nama: "Apple iPhone 15 Pro Max",
        merek: "Apple",
        id_kustom: "IPH15PM",
        tipe: "Smartphone",
      },
      {
        nama: "Apple iPhone 15 Pro 256GB",
        merek: "Apple",
        id_kustom: "IPH15P256",
        tipe: "Smartphone",
      },
    ],
    {
      nama: "Apple iPhone 15 Pro",
      merek: "Apple",
      id_kustom: "IPH15P",
      tipe: "Smartphone",
    },
    undefined,
    2,
  );

  assert.equal(candidates.length, 2);
});
