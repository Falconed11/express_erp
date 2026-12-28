import "dotenv/config";
import express from "express";
import _bodyParser from "body-parser";
import cors from "cors";
import multer from "multer";
import cookieParser from "cookie-parser";
import { randomUUID } from "node:crypto";
import { writeApiLog } from "./src/utils/api-logger.js";

const app = express();
const port = process.env.PORT || 3001;

// set up cors
// app.use(cors());
// app.options("*", cors()); // preflight requests

app.use(cookieParser());

app.use(
  cors({
    origin: process.env.TRUSTED_ORIGINS?.split(","),
    credentials: true,
  }),
);

// app.use(
//   cors({
//     origin: true, // This reflects the request origin
//     credentials: true,
//   }),
// );

// multer setup
// const storage = multer.memoryStorage();
// const upload = multer({ dest: "nota/" });

const createMulterStorage = (path, generateFileName) =>
  multer.diskStorage({
    destination: (req, file, cb) => cb(null, path),
    filename: (req, file, cb) => cb(null, generateFileName(file)),
  });

const timeNow = new Date().getTime();

const _storage = createMulterStorage("nota/", () => timeNow + ".jpeg");
const storageLogo = createMulterStorage(
  "logo/",
  (file) => timeNow + "-" + file.originalname,
);
const storageImages = createMulterStorage(
  "images/",
  (file) => timeNow + "-" + file.originalname,
);

// const storage = multer.diskStorage({
//   destination: (req, file, cb) => cb(null, "nota/"),
//   filename: (req, file, cb) => cb(null, new Date().getTime() + `.jpeg`),
// });

// const storageLogo = multer.diskStorage({
//   destination: (req, file, cb) => cb(null, "logo/"),
//   filename: (req, file, cb) => cb(null, file.originalname),
// });

const uploadLogo = multer({ storage: storageLogo });
const _uploadImages = multer({ storage: storageImages });

// utils imports
import test from "./repositories/test.cjs"; // if still CJS
import { createUsernameChangeService } from "./src/modules/auth/username-change.service.js";
import aktivitassales from "./repositories/aktivitassales.cjs";
import _alat from "./repositories/alat.cjs";
import _alat2 from "./repositories/alat.2.0.0.cjs";
import alat3 from "./repositories/alat.3.0.0.cjs";
import bank from "./repositories/bank.cjs";
import customer from "./repositories/customer.cjs";
import dashboard from "./repositories/dashboard.cjs";
import gudang from "./repositories/gudang.cjs";
import karyawan from "./repositories/karyawan.cjs";
import kategorioperasionalkantor from "./repositories/kategorioperasionalkantor.cjs";
import kategoriproduk from "./repositories/kategoriproduk.cjs";
import kategoriproyek from "./repositories/kategoriproyek.cjs";
import keranjangnota from "./repositories/keranjangnota.cjs";
import keranjangproyek from "./repositories/keranjangproyek.cjs";
import keteranganpenawaran from "./repositories/keteranganpenawaran.cjs";
import klien from "./repositories/klien.cjs";
import kwitansi from "./repositories/kwitansi.cjs";
import laporan from "./repositories/laporan.cjs";
import merek from "./repositories/merek.cjs";
import metodepembayaran from "./repositories/metodepembayaran.cjs";
import metodepengeluaran from "./repositories/metodepengeluaran.cjs";
import nota from "./repositories/nota.cjs";
import operasionalkantor from "./repositories/operasionalkantor.cjs";
import pengeluaran from "./repositories/pengeluaran.cjs";
import pengeluaranperusahaan from "./repositories/pengeluaranperusahaan.cjs";
import pengeluaranproyek from "./repositories/pengeluaranproyek.cjs";
import pembayaranproyek from "./repositories/pembayaranproyek.cjs";
import peran from "./repositories/peran.cjs";
import perusahaan from "./repositories/perusahaan.cjs";
import produk from "./repositories/produk.cjs";
import produkmasuk from "./repositories/produkmasuk.cjs";
import produkkeluar from "./repositories/produkkeluar.cjs";
import proyek from "./repositories/proyek.cjs";
import proyekCatatanKlien from "./repositories/proyek-catatan-klien.cjs";
import proyek_keteranganpenawaran from "./repositories/proyek_keteranganpenawaran.cjs";
import rekapitulasiproyek from "./repositories/rekapitulasiproyek.cjs";
import statuskaryawan from "./repositories/statuskaryawan.cjs";
import statusproyek from "./repositories/statusproyek.cjs";
import statustodolist from "./repositories/statustodolist.cjs";
import stok from "./repositories/stok.cjs";
import subkategoriproduk from "./repositories/subkategoriproduk.cjs";
import subproyek from "./repositories/subproyek.cjs";
import todolist from "./repositories/todolist.cjs";
import user from "./repositories/user.cjs";
import userSettings from "./repositories/user-settings.cjs";
import vendor from "./repositories/vendor.cjs";

// v2
import appConfigRoutes from "./src/modules/app-config/app-config.route.js";
import jenisAktivitasSalesRoutes from "./src/modules/jenis-aktivitas-sales/jenis-aktivitas-sales.route.js";
import roleSwitchRoutes from "./src/modules/auth/role-switch.route.js";
import produkHargaDefaultRoutes from "./src/modules/produk-harga-default/produk-harga-default.route.js";
import perusahaanPajakDefaultRoutes from "./src/modules/perusahaan-pajak-default/perusahaan-pajak-default.route.js";
import akuntansiRoutes from "./src/modules/akuntansi/transaksi.route.js";
import coaFilterMapRoutes from "./src/modules/coa/coa-filter-map.route.js";
import coaFilterRoutes from "./src/modules/coa/coa-filter.route.js";
import coaRoutes from "./src/modules/coa/coa.route.js";
import coaRoleVisibilityRoutes from "./src/modules/coa/coa-role-visibility.route.js";
import coaSubTypeRoutes from "./src/modules/coa/coa-subtype.route.js";
import coaTypeRoutes from "./src/modules/coa/coa-type.route.js";
import golonganInstansiRoutes from "./src/routes/golongan-instansi.routes.js";
import jenisInstansiRoutes from "./src/routes/jenis-instansi.routes.js";
import jenisProyekRoutes from "./src/routes/jenis-proyek.routes.js";
import lemburRoutes from "./src/modules/lembur/lembur.route.js";
import jenisLemburRoutes from "./src/modules/lembur/jenis-lembur.route.js";
import jurnalRoutes from "./src/modules/akuntansi/jurnal.route.js";
import jurnalFormRoutes from "./src/modules/akuntansi/jurnal-form.route.js";
import jurnalExpressionRoutes from "./src/modules/akuntansi/jurnal-expression.route.js";
import jurnalFormExpressionRoutes from "./src/modules/akuntansi/jurnal-form-expression.route.js";
import keranjangProyekRoutes from "./src/routes/keranjang-proyek.routes.js";
import laporanRelationRoutes from "./src/modules/akuntansi/laporan-relation.route.js";
import laporanRoutes from "./src/modules/akuntansi/laporan.route.js";
import metodePembayaranRoutes from "./src/routes/metode-pembayaran.routes.js";
import operasionalKantorRoutes from "./src/routes/operasional-kantor.routes.js";
import operasionalProduksiRoutes from "./src/routes/operasional-produksi.routes.js";
import pembayaranProyekRoutes from "./src/routes/pembayaran-proyek.routes.js";
import pengeluaranProyekRoutes from "./src/routes/pengeluaran-proyek.routes.js";
import peristiwaCoaMapRoutes from "./src/modules/coa/peristiwa-coa-map.route.js";
import peristiwaRoutes from "./src/modules/coa/peristiwa.route.js";
import perusahaanRoutes, {
  publicPerusahaanRoutes,
} from "./src/routes/perusahaan.routes.js";
import produkRoutes from "./src/modules/produk/produk.routes.js";
import produkKeluarRoutes from "./src/modules/produk-keluar/produk-keluar.routes.js";
import produkMasukPembayaranRoutes from "./src/modules/produkmasuk-pembayaran/produkmasuk-pembayaran.route.js";
import produkStockRoutes from "./src/modules/produk-stock/produk-stock.routes.js";
import projectApprovalRoutes from "./src/modules/project-approval/project-approval.route.js";
import keteranganKhususPenawaranRoutes from "./src/modules/keterangan-khusus-penawaran/keterangan-khusus-penawaran.route.js";
import systemSeedRoutes from "./src/modules/system-seed/system-seed.route.js";
import proyekRoutes from "./src/routes/proyek.routes.js";
import transferBank from "./src/routes/transfer-bank.routes.js";
import vendorJenisRoutes from "./src/modules/vendor/vendor-jenis.route.js";
import deviceMonitorRoutes from "./src/modules/device-monitor/device-monitor.route.js";
import liveChatRoutes from "./src/modules/live-chat/live-chat.route.js";
import { createTargetSalesRouter } from "./src/modules/target-sales/target-sales.route.js";
import { createReportGradesRouter } from "./src/modules/report-grades/report-grades.route.js";
import { createAttendanceRouter } from "./src/modules/attendance/attendance.route.js";
import { createAuditLogRouter } from "./src/modules/audit-log/audit-log.route.js";

import errorMiddleware from "./src/middlewares/error.middleware.js";
import verifyToken from "./src/middlewares/auth.middleware.js";
import { requireProjectDeleteRole } from "./src/middlewares/project-delete.middleware.js";

// app.use((req, res, next) => {
//   if (req.is("application/json")) {
//     bodyParser.json({ limit: "50mb" })(req, res, next);
//   } else if (req.is("application/x-www-form-urlencoded")) {
//     bodyParser.urlencoded({ limit: "50mb", extended: true })(req, res, next);
//   } else {
//     next(); // let multer or other middleware handle it
//   }
// });

// // Parse JSON bodies
// app.use(bodyParser.json({ limit: "50mb" }));
// // Parse URL-encoded bodies (e.g., form data)
// app.use(bodyParser.urlencoded({ limit: "50mb", extended: true }));

// // Parse JSON bodies
app.use(express.json({ limit: "50mb" }));
// // Parse URL-encoded bodies (e.g., form data)
app.use(express.urlencoded({ limit: "50mb", extended: true }));

// app.use(multer({ storage }).single("file"));

app.use((req, res, next) => {
  if (req.path.startsWith("/api/")) {
    const requestId = randomUUID();
    const startedAt = Date.now();
    const requestUrl = new URL(req.originalUrl, "http://localhost");
    const queryKeys = [...new Set(requestUrl.searchParams.keys())].sort();
    const resourceIds = Object.fromEntries(
      ["id", "id_proyek", "id_perusahaan"].flatMap((key) => {
        const value = requestUrl.searchParams.get(key);
        return value && /^\d+$/.test(value) ? [[key, value]] : [];
      }),
    );
    const requestDetails = {
      method: req.method,
      path: req.path,
      queryKeys,
      ...(Object.keys(resourceIds).length ? { resourceIds } : {}),
    };
    req.requestId = requestId;
    res.setHeader("X-Request-Id", requestId);
    writeApiLog("request_started", {
      requestId,
      ...requestDetails,
    });

    res.once("finish", () => {
      writeApiLog("request_finished", {
        requestId,
        ...requestDetails,
        statusCode: res.statusCode,
        durationMs: Date.now() - startedAt,
      });
    });
    res.once("close", () => {
      if (!res.writableFinished) {
        writeApiLog("response_aborted", {
          requestId,
          ...requestDetails,
          statusCode: res.statusCode,
          durationMs: Date.now() - startedAt,
        });
      }
    });
  }
  next();
});
app.use("/logo", express.static("logo"));

app.get("/", (req, res) => {
  res.send("Hello World!");
});

// (no JWT required)
// login
app.post("/api/login", async (req, res) => {
  console.log("Login triggered");
  try {
    const result = await user.login(req.body);
    res.json(result);
  } catch (err) {
    console.log(err.message);
    res.status(400).json({ message: err.message });
  }
});
app.use("/api/v2/perusahaan", publicPerusahaanRoutes);

// JWT verification middleware - protect all routes below
app.use(verifyToken);

app.use("/api/v2/perusahaan", perusahaanRoutes);
app.use("/api/auth/role-switch", roleSwitchRoutes);

app.get("/api/auth/me", (req, res) => {
  res.json(req.user);
});

app.use("/api/v2/app-config", appConfigRoutes);
app.use("/api/v2/audit-log", createAuditLogRouter());
app.use("/api/v2/attendance", createAttendanceRouter());
app.use("/api/v2/lembur", lemburRoutes);
app.use("/api/v2/jenis-lembur", jenisLemburRoutes);
app.use("/api/v2/report-grades", createReportGradesRouter());
app.use("/api/v2/jenis-aktivitas-sales", jenisAktivitasSalesRoutes);
app.use("/api/v2/device-monitor", deviceMonitorRoutes);
app.use("/api/v2/live-chat", liveChatRoutes);
app.use(
  "/api/v2/target-kunjungan",
  createTargetSalesRouter({
    tableName: "target_kunjungan",
    isVisitTarget: true,
  }),
);
app.use(
  "/api/v2/target-omset",
  createTargetSalesRouter({
    tableName: "target_omset",
    isVisitTarget: false,
  }),
);
app.use("/api/v2/produk-harga-default", produkHargaDefaultRoutes);
app.use("/api/v2/perusahaan-pajak-default", perusahaanPajakDefaultRoutes);
app.use("/api/v2/coa-filter-map", coaFilterMapRoutes);
app.use("/api/v2/coa-filter", coaFilterRoutes);
app.use("/api/v2/coa", coaRoutes);
app.use("/api/v2/coa-role-visibility", coaRoleVisibilityRoutes);
app.use("/api/v2/coa-subtype", coaSubTypeRoutes);
app.use("/api/v2/coa-type", coaTypeRoutes);
app.use("/api/v2/golongan-instansi", golonganInstansiRoutes);
app.use("/api/v2/jenis-instansi", jenisInstansiRoutes);
app.use("/api/v2/jenis-proyek", jenisProyekRoutes);
app.use("/api/v2/jurnal", jurnalRoutes);
app.use("/api/v2/jurnal-form", jurnalFormRoutes);
app.use("/api/v2/jurnal-expression", jurnalExpressionRoutes);
app.use("/api/v2/jurnal-form-expression", jurnalFormExpressionRoutes);
app.use("/api/v2/keranjang-proyek", keranjangProyekRoutes);
app.use("/api/v2/laporan", laporanRoutes);
app.use("/api/v2/laporan-relation", laporanRelationRoutes);
app.use("/api/v2/metode-pembayaran", metodePembayaranRoutes);
app.use("/api/v2/operasional-kantor", operasionalKantorRoutes);
app.use("/api/v2/operasional-produksi", operasionalProduksiRoutes);
app.use("/api/v2/pembayaran-proyek", pembayaranProyekRoutes);
app.use("/api/v2/pengeluaran-proyek", pengeluaranProyekRoutes);
app.use("/api/v2/peristiwa", peristiwaRoutes);
app.use("/api/v2/peristiwa-coa-map", peristiwaCoaMapRoutes);
app.use("/api/v2/proyek", proyekRoutes);
app.use("/api/v2/produk", produkRoutes);
app.use("/api/v2/produk-keluar", produkKeluarRoutes);
app.use("/api/v2/produkmasuk-pembayaran", produkMasukPembayaranRoutes);
app.use("/api/v2/produk-stock", produkStockRoutes);
app.use("/api/v2/project-approval", projectApprovalRoutes);
app.use("/api/v2/keterangan-khusus-penawaran", keteranganKhususPenawaranRoutes);
app.use("/api/v2/system-seed", systemSeedRoutes);
app.use("/api/v2/transaksi", akuntansiRoutes);
app.use("/api/v2/transfer-bank", transferBank);
app.use("/api/v2/vendor-jenis", vendorJenisRoutes);

//tes
app.get("/api/test", async (req, res) => {
  const _list = test
    .test(req.query)
    .then((result) => res.json(result))
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.post("/api/test", async (req, res) => {
  const _result = await test
    .create(req.body)
    .then((_result) => res.json({ message: "Produk berhasil ditambahkan" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.put("/api/test", async (req, res) => {
  const _result = await test
    .update(req.body)
    .then((_result) => res.json({ message: "Data berhasil diubah" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.delete("/api/test", async (req, res) => {
  test
    .destroy(req.body)
    .then((_result) => res.json({ message: "Data berhasil dihapus" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});

const rejectUnauthorizedVerification = (req, res) => {
  const { verified } = req.body;
  if (
    verified !== undefined &&
    ![true, 1, "1", false, 0, "0"].includes(verified)
  ) {
    res.status(400).json({ message: "Status verifikasi tidak valid." });
    return true;
  }
  if (customer.canSetVerifiedOnCreate(req.user?.peran, req.body.verified)) {
    return false;
  }
  res.status(403).json({
    message: "Hanya owner atau super yang dapat membuat instansi terverifikasi.",
  });
  return true;
};
const verifiedForCreate = (req) =>
  customer.verifiedForCreator(req.user?.peran, req.body.verified);

// aktivitassales
app.get("/api/aktivitassales", async (req, res) => {
  const list = aktivitassales.list(req.query);
  res.json(await list);
});
app.post("/api/aktivitassales", async (req, res) => {
  if (rejectUnauthorizedVerification(req, res)) return;
  const _result = await aktivitassales
    .create({
      ...req.body,
      created_by: req.user?.id_karyawan ?? null,
      verified: verifiedForCreate(req),
    })
    .then((_result) => res.json({ message: "Data berhasil ditambahkan" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.put("/api/aktivitassales", async (req, res) => {
  const _result = await aktivitassales
    .update({
      ...req.body,
      updated_by: req.user?.id_karyawan ?? null,
      isSuper: req.user?.peran === "super",
    })
    .then((_result) => res.json({ message: "Data berhasil diubah" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.delete("/api/aktivitassales", async (req, res) => {
  aktivitassales
    .destroy({
      ...req.body,
      isSuper: req.user?.peran === "super",
    })
    .then((_result) => res.json({ message: "Data berhasil dihapus" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});

// alat
app.post("/api/importpengeluaranproyek", async (req, res) => {
  const _result = alat3
    .importPengeluaranProyek(req.body)
    .then((result) =>
      res.json({
        message: result?.msg ?? "no msg",
        result,
        err: result.err ?? null,
      }),
    )
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.post("/api/importpembayaranproyek", async (req, res) => {
  const _result = await alat3
    .importPembayaranProyek(req.body)
    .then((result) =>
      res.json({
        message: result?.msg ?? "no msg",
        result,
        err: result.err ?? null,
      }),
    )
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.post("/api/importoperasionalkantor", async (req, res) => {
  const _result = await alat3
    .importOperasionalKantor(req.body)
    .then((result) =>
      res.json({
        message: result?.msg ?? "no msg",
        result,
        err: result.err ?? null,
      }),
    )
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.post("/api/importproduk", async (req, res) => {
  const _result = await alat3
    .importProduk(req.body)
    .then((result) =>
      res.json({
        message: result?.msg ?? "no msg",
        result,
        err: result.err ?? null,
      }),
    )
    .catch((e) => res.status(400).json({ message: e.message }));
});

// bank
app.get("/api/bank", async (req, res) => {
  const _result = bank
    .list(req.query)
    .then((result) =>
      res.json({
        message: result?.msg || "no msg",
        result,
        err: result.err || null,
      }),
    )
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.post("/api/bank", async (req, res) => {
  const _result = await bank
    .create(req.body)
    .then((result) =>
      res.json({
        message: result?.msg ?? "no msg",
        result,
        err: result.err ?? null,
      }),
    )
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.put("/api/bank", async (req, res) => {
  const _result = await bank
    .update(req.body)
    .then((result) =>
      res.json({
        message: result?.msg ?? "no msg",
        result,
        err: result.err ?? null,
      }),
    )
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.delete("/api/bank", async (req, res) => {
  const _result = await bank
    .destroy(req.body)
    .then((result) =>
      res.json({
        message: result?.msg ?? "no msg",
        result,
        err: result.err ?? null,
      }),
    )
    .catch((e) => res.status(400).json({ message: e.message }));
});

// customer
const canManageActiveStatus = (req) =>
  customer.canManageVerified(req.user?.peran);
app.get("/api/customer", async (req, res) => {
  const requestsInactive =
    [true, 1, "1"].includes(req.query.includeInactive) ||
    [false, 0, "0"].includes(req.query.aktif);
  if (requestsInactive && !customer.canViewInactive(req.user?.peran)) {
    return res.status(403).json({ message: "Akses data non aktif ditolak." });
  }
  const list = customer.list(req.query);
  res.json(await list);
});
app.post("/api/customer", async (req, res) => {
  if (rejectUnauthorizedVerification(req, res)) return;
  const actorId = req.user?.id_karyawan ?? null;
  const _result = await customer
    .create({
      ...req.body,
      created_by: actorId,
      verified: verifiedForCreate(req),
      updated_by: actorId,
      lastuser: actorId,
    })
    .then((_result) => res.json({ message: "customer berhasil ditambahkan" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.put("/api/customer", async (req, res) => {
  const isSales = req.user?.peran === "sales";
  if (req.body.verified !== undefined && !canManageActiveStatus(req)) {
    return res.status(403).json({
      success: false,
      message: "Hanya owner atau super yang dapat mengubah status verifikasi instansi.",
    });
  }
  if (
    req.body.aktif !== undefined &&
    !canManageActiveStatus(req) &&
    !isSales
  ) {
    return res.status(403).json({
      success: false,
      message: "Hanya owner atau super yang dapat mengubah status instansi.",
    });
  }
  const actorId = req.user?.id_karyawan ?? null;
  if (isSales && actorId == null) {
    return res.status(403).json({
      message: "Akun Sales tidak memiliki identitas karyawan yang valid.",
    });
  }
  const id = Number(req.body.id);
  if (isSales && (!Number.isInteger(id) || id < 1)) {
    return res.status(400).json({ message: "Id instansi wajib diisi." });
  }
  try {
    const result = await customer.update({
      ...req.body,
      lastuser: undefined,
      updated_by: actorId,
      salesOwnerId: isSales ? actorId : undefined,
    });
    if (isSales && result.affectedRows === 0) {
      const [instansi] = await customer.list({ id });
      if (!customer.canSalesEditUnverified(instansi, actorId)) {
        return res.status(403).json({
          message:
            "Sales hanya dapat mengubah instansi milik mereka yang belum terverifikasi.",
        });
      }
    }
    res.json({ message: "customer berhasil diubah" });
  } catch (e) {
    res.status(400).json({ message: e.message });
  }
});
app.put("/api/customer/deactivate-all", async (req, res) => {
  if (!canManageActiveStatus(req)) {
    return res.status(403).json({
      success: false,
      message: "Hanya owner atau super yang dapat menonaktifkan instansi.",
    });
  }
  try {
    const result = await customer.deactivateAll({
      updated_by: req.user?.id_karyawan,
    });
    res.json(result);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});
app.put("/api/transfercustomer", async (req, res) => {
  try {
    const result = await customer.transfer(req.body);
    res.json(result);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});
app.delete("/api/customer", async (req, res) => {
  if (!canManageActiveStatus(req)) {
    return res.status(403).json({
      success: false,
      message: "Sales tidak memiliki izin untuk menonaktifkan customer.",
    });
  }
  customer
    .destroy({ ...req.body, updated_by: req.user?.id_karyawan })
    .then((_result) => res.json({ message: "customer berhasil dinonaktifkan" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});

// dashboard
app.get("/api/sumpenawaran", async (req, res) => {
  const list = dashboard.sumPenawaran(req.query);
  res.json(await list);
});
app.post("/api/proyek", async (req, res) => {
  if (rejectUnauthorizedVerification(req, res)) return;
  const _result = await proyek
    .create({
      ...req.body,
      verified: verifiedForCreate(req),
      created_by: req.user?.id_karyawan ?? null,
      updated_by: req.user?.id_karyawan ?? null,
      lastuser: req.user?.id_karyawan ?? null,
    })
    .then((result) =>
      res.json({
        message: "Proyek berhasil ditambahkan",
        ...result,
      }),
    )
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.put("/api/proyek", async (req, res) => {
  if (rejectUnauthorizedVerification(req, res)) return;
  const _result = await proyek
    .update({
      ...req.body,
      verified: verifiedForCreate(req),
      user: req.user,
      created_by: req.user?.id_karyawan ?? null,
      updated_by: req.user?.id_karyawan ?? null,
      lastuser: req.user?.id_karyawan ?? null,
    })
    .then((_result) => res.json({ message: "Proyek berhasil diubah" }))
    .catch((e) => res.status(e.statusCode || 400).json({ message: e.message }));
});
app.delete("/api/proyek", requireProjectDeleteRole, async (req, res) => {
  proyek
    .destroy(req.body)
    .then((_result) => res.json({ message: "Proyek berhasil dihapus" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});

// karyawan
app.get("/api/karyawan", async (req, res) => {
  const list = karyawan.list(req.query);
  res.json(await list);
});
app.post("/api/karyawan", async (req, res) => {
  const _result = await karyawan
    .create({
      ...req.body,
      created_by: req.user?.id_karyawan ?? null,
      updated_by: req.user?.id_karyawan ?? null,
      lastuser: req.user?.id_karyawan ?? null,
    })
    .then((_result) => res.json({ message: "karyawan berhasil ditambahkan" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.put("/api/karyawan", async (req, res) => {
  const _result = await karyawan
    .update({
      ...req.body,
      updated_by: req.user?.id_karyawan ?? null,
      lastuser: req.user?.id_karyawan ?? null,
    })
    .then((_result) => res.json({ message: "karyawan berhasil diubah" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.put("/api/transferkaryawan", async (req, res) => {
  try {
    const result = await karyawan.transfer(req.body);
    res.json({ message: "Transfer data berhasil", result });
  } catch (err) {
    res.status(400).json({ message: err.message || "Unknown Error" });
  }
});
app.delete("/api/karyawan", async (req, res) => {
  karyawan
    .destroy(req.body)
    .then((_result) => res.json({ message: "karyawan berhasil dihapus" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});

// kategorioperasionalkantor
app.get("/api/kategorioperasionalkantor", async (req, res) => {
  const list = kategorioperasionalkantor.list(req.query);
  res.json(await list);
});
app.post("/api/kategorioperasionalkantor", async (req, res) => {
  const _result = await kategorioperasionalkantor
    .create(req.body)
    .then((_result) =>
      res.json({ message: "Kategori Operasional Kantor berhasil ditambahkan" }),
    )
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.put("/api/kategorioperasionalkantor", async (req, res) => {
  const _result = await kategorioperasionalkantor
    .update(req.body)
    .then((_result) =>
      res.json({ message: "Kategori Operasional Kantor berhasil diubah" }),
    )
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.put("/api/transferoperasionalkantor", async (req, res) => {
  try {
    const result = await kategorioperasionalkantor.transfer(req.body);
    res.json(result);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});
app.delete("/api/kategorioperasionalkantor", async (req, res) => {
  kategorioperasionalkantor
    .destroy(req.body)
    .then((_result) =>
      res.json({ message: "Kategori Operasional Kantor berhasil dihapus" }),
    )
    .catch((e) => res.status(400).json({ message: e.message }));
});

// kategoriproyek
app.get("/api/kategoriproyek", async (req, res) => {
  const list = kategoriproyek.list(req.query);
  res.json(await list);
});
app.post("/api/kategoriproyek", async (req, res) => {
  const _result = await kategoriproyek
    .create(req.body)
    .then((_result) =>
      res.json({ message: "kategoriproyek berhasil ditambahkan" }),
    )
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.put("/api/transfercustomer", async (req, res) => {
  const _result = await kategoriproyek
    .transfer(req.body)
    .then((_result) =>
      res.json({ message: "Transfer kategoriproyek berhasil" }),
    )
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.put("/api/kategoriproyek", async (req, res) => {
  const _result = await kategoriproyek
    .update(req.body)
    .then((_result) => res.json({ message: "kategoriproyek berhasil diubah" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.delete("/api/kategoriproyek", async (req, res) => {
  kategoriproyek
    .destroy(req.body)
    .then((_result) => res.json({ message: "kategoriproyek berhasil dihapus" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});

// keranjangnota
app.get("/api/keranjangnota", async (req, res) => {
  const list = keranjangnota.list(req.query);
  res.json(await list);
});
app.post("/api/keranjangnota", async (req, res) => {
  const _result = await keranjangnota
    .create(req.body)
    .then((_result) =>
      res.json({
        message: "Keranjang Nota berhasil ditambahkan",
      }),
    )
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.put("/api/keranjangnota", async (req, res) => {
  const _result = await keranjangnota
    .update(req.body)
    .then((_result) => res.json({ message: "Keranjang Nota berhasil diubah" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.delete("/api/keranjangnota", async (req, res) => {
  keranjangnota
    .destroy(req.body)
    .then((_result) => res.json({ message: "Keranjang Nota berhasil dihapus" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});

// keranjangproyek
app.get("/api/keranjangproyek", async (req, res) => {
  const _list = keranjangproyek
    .list({ ...req.query, id_perusahaan: req.user?.id_perusahaan })
    .then((result) => res.json(result))
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.get("/api/versikeranjangproyek", async (req, res) => {
  const list = keranjangproyek.listVersion(req.query);
  res.json(await list);
});
app.post("/api/keranjangproyek", async (req, res) => {
  try {
    const result = await keranjangproyek.create({
      ...req.body,
      userRole: req.user?.peran,
      allowCatalogReactivation: canManageActiveStatus(req),
    });
    res.json({ message: "Data berhasil ditambahkan", data: result });
  } catch (e) {
    res
      .status(e.statusCode || 400)
      .json({ message: e.message || "Unknown Error" });
  }
});
app.post("/api/versibarukeranjangproyek", async (req, res) => {
  const _result = await keranjangproyek
    .createNewVersion(req.body)
    .then((_result) => res.json({ message: "Versi baru berhasil ditambahkan" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.put("/api/keranjangproyek", async (req, res) => {
  try {
    const result = await keranjangproyek.update(req.body);
    res.json({ message: "Data berhasil ditambahkan", data: result });
  } catch (e) {
    res.status(400).json({ message: e.message || "Unknown Error" });
  }
});
app.post("/api/keranjangproyek/reorder", async (req, res) => {
  try {
    const result = await keranjangproyek.reorder(req.body);
    res.json({ message: "Urutan produk berhasil diperbarui", data: result });
  } catch (e) {
    res.status(400).json({ message: e.message || "Unknown Error" });
  }
});
app.put("/api/keranjangproyekupdatehargabypersenprovit", async (req, res) => {
  const _result = await keranjangproyek
    .updateHargaJualByPersenProvit(req.body)
    .then((_result) => res.json({ message: "Update harga jual berhasil" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.delete("/api/keranjangproyek/:id?", async (req, res) => {
  const { body, params } = req;
  try {
    keranjangproyek.destroy({ ...body, ...params });
    res.json({ message: "Produk berhasil dihapus" });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// keteranganpenawaran
app.get("/api/keteranganpenawaran", async (req, res) => {
  try {
    const list = await keteranganpenawaran.list(req.query);
    res.json(list);
  } catch (e) {
    writeApiLog("handler_error", {
      requestId: req.requestId,
      method: req.method,
      path: req.path,
      errorName: e.name,
      errorCode: e.code,
      errorNumber: e.errno,
      sqlState: e.sqlState,
    });
    res.status(400).json({ error: e.message || "Unknown error" });
  }
});
app.post("/api/keteranganpenawaran", async (req, res) => {
  const _result = await keteranganpenawaran
    .create(req.body)
    .then((_result) => res.json({ message: "Data berhasil ditambahkan" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.put("/api/keteranganpenawaran", async (req, res) => {
  const _result = await keteranganpenawaran
    .update(req.body)
    .then((_result) => res.json({ message: "Data berhasil diubah" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.delete("/api/keteranganpenawaran", async (req, res) => {
  keteranganpenawaran
    .destroy(req.body)
    .then((_result) => res.json({ message: "Data berhasil dihapus" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});

// kwitansi
app.get("/api/kwitansi", async (req, res) => {
  const list = kwitansi.list(req.query);
  res.json(await list);
});
app.post("/api/kwitansi", async (req, res) => {
  const _result = await kwitansi
    .create(req.body)
    .then((_result) =>
      res.json({
        message: "Kwitansi berhasil ditambahkan",
      }),
    )
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.put("/api/kwitansi", async (req, res) => {
  const _result = await kwitansi
    .update(req.body)
    .then((_result) => res.json({ message: "Kwitansi berhasil diubah" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.delete("/api/kwitansi", async (req, res) => {
  kwitansi
    .destroy(req.body)
    .then((_result) => res.json({ message: "Kwitansi berhasil dihapus" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});

// laporan
app.get("/api/totaloperasional", async (req, res) => {
  const list = laporan.totalOperasional(req.query);
  res.json(await list);
});
app.get("/api/omset", async (req, res) => {
  const list = laporan.omset(req.query);
  res.json(await list);
});
app.get("/api/laporanpenawaran", async (req, res) => {
  const list = laporan.penawaran(req.query);
  res.json(await list);
});

// metodepembayaran
app.get("/api/metodepembayaran", async (req, res) => {
  try {
    const list = metodepembayaran.list({
      ...req.query,
      id_perusahaan: req.user?.id_perusahaan,
    });
    const data = await list;
    if (req.query.config_sumber_dana) {
      return res.json({ success: true, message: "Success", data });
    }
    res.json(data);
  } catch (error) {
    res.status(error.statusCode || 400).json({ message: error.message });
  }
});
app.get("/api/totalbank", async (req, res) => {
  const list = metodepembayaran.total(req.query);
  res.json(await list);
});
app.post("/api/metodepembayaran", async (req, res) => {
  try {
    const result = await metodepembayaran.create({
      ...req.body,
      companyId: req.user?.id_perusahaan,
    });
    res.json({
      message: "metodepembayaran berhasil ditambahkan",
      insertId: result.insertId,
    });
  } catch (error) {
    res.status(error.statusCode || 400).json({ message: error.message });
  }
});
app.put("/api/metodepembayaran", async (req, res) => {
  try {
    const result = await metodepembayaran.update({
      ...req.body,
      companyId: req.user?.id_perusahaan,
    });
    res.json({
      message: "metodepembayaran berhasil diubah",
      affectedRows: result?.affectedRows ?? 0,
    });
  } catch (error) {
    res.status(error.statusCode || 400).json({ message: error.message });
  }
});
app.put("/api/transferbank", async (req, res) => {
  try {
    await metodepembayaran.transferBank({
      ...req.body,
      companyId: req.user?.id_perusahaan,
    });
    res.json({ message: "metodepembayaran berhasil diubah" });
  } catch (error) {
    res.status(error.statusCode || 400).json({ message: error.message });
  }
});
app.delete("/api/metodepembayaran", async (req, res) => {
  try {
    await metodepembayaran.destroy({
      ...req.body,
      companyId: req.user?.id_perusahaan,
    });
    res.json({ message: "metodepembayaran berhasil dihapus" });
  } catch (error) {
    res.status(error.statusCode || 400).json({ message: error.message });
  }
});

// nota
app.get("/api/nota", async (req, res) => {
  const list = nota.list(req.query);
  res.json(await list);
});
app.post("/api/nota", async (req, res) => {
  const _result = await nota
    .create(req.body)
    .then((_result) =>
      res.json({
        message: "Nota berhasil ditambahkan",
      }),
    )
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.put("/api/nota", async (req, res) => {
  const _result = await nota
    .update(req.body)
    .then((_result) => res.json({ message: "Nota berhasil diubah" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.delete("/api/nota", async (req, res) => {
  nota
    .destroy(req.body)
    .then((_result) => res.json({ message: "Nota berhasil dihapus" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});

// peran
app.get("/api/peran", async (req, res) => {
  const list = peran.list(req.query);
  res.json(await list);
});
app.post("/api/peran", async (req, res) => {
  try {
    const result = await peran.create(req.body);
    res.json({ message: "Perusahaan berhasil ditambahkan", data: result });
  } catch (e) {
    res.status(400).json({ message: e.message || "Unknown Error" });
  }
});
app.put("/api/peran", async (req, res) => {
  try {
    const result = await peran.update(req.body);
    res.json({ message: "Perusahaan berhasil ditambahkan", data: result });
  } catch (e) {
    res.status(400).json({ message: e.message || "Unknown Error" });
  }
});
app.delete("/api/peran", async (req, res) => {
  peran
    .destroy(req.body)
    .then((_result) => res.json({ message: "peran berhasil dihapus" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});

// perusahaan
app.get("/api/perusahaan", async (req, res) => {
  const list = perusahaan.list(req.query);
  res.json(await list);
});
app.post("/api/perusahaan", uploadLogo.single("file"), async (req, res) => {
  try {
    const filename = req?.file?.filename || null;
    const result = await perusahaan.create({
      ...req.body,
      logo: filename,
    });
    res.json({ message: "Perusahaan berhasil ditambahkan", data: result });
  } catch (e) {
    res.status(400).json({ message: e.message });
  }
});
app.put("/api/perusahaan", uploadLogo.single("file"), async (req, res) => {
  try {
    const filename = req?.file?.filename || null;
    const result = await perusahaan.update({
      ...req.body,
      logo: filename,
    });
    res.json({ message: "Perusahaan berhasil ditambahkan", data: result });
  } catch (e) {
    res.status(400).json({ message: e.message });
  }
});
app.delete("/api/perusahaan", async (req, res) => {
  perusahaan
    .destroy(req.body)
    .then((_result) => res.json({ message: "perusahaan berhasil dihapus" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});

// pembayaranproyek
app.get("/api/pembayaranproyek", async (req, res) => {
  if (!pembayaranproyek.isValidPaymentStatus(req.query.status)) {
    return res.status(400).json({ message: "Status pembayaran tidak valid." });
  }
  const list = pembayaranproyek.list({
    ...req.query,
    id_perusahaan: req.user
      ? (req.user.id_perusahaan ?? undefined)
      : req.query.id_perusahaan,
  });
  res.json(await list);
});
app.get("/api/totalpembayaranproyek", async (req, res) => {
  const list = pembayaranproyek.total(req.query);
  res.json(await list);
});
app.post("/api/pembayaranproyek", async (req, res) => {
  const _result = await pembayaranproyek
    .create({
      ...req.body,
      created_by: req.user?.id_karyawan ?? req.body.created_by ?? null,
    })
    .then((_result) =>
      res.json({ message: "Pembayaran Proyek berhasil ditambahkan" }),
    )
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.put("/api/pembayaranproyek", async (req, res) => {
  const _result = await pembayaranproyek
    .update({
      ...req.body,
      updated_by: req.user?.id_karyawan ?? req.body.updated_by ?? null,
    })
    .then((_result) =>
      res.json({ message: "Pembayaran Proyek berhasil diubah" }),
    )
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.delete("/api/pembayaranproyek", async (req, res) => {
  pembayaranproyek
    .destroy(req.body)
    .then((_result) =>
      res.json({ message: "Pembayaran Proyek berhasil dihapus" }),
    )
    .catch((e) => res.status(400).json({ message: e.message }));
});

// pengeluaranproyek
app.get("/api/pengeluaranproyek", async (req, res) => {
  const list = pengeluaranproyek.list(req.query);
  res.json(await list);
});
app.post("/api/pengeluaranproyek", async (req, res) => {
  const _result = await pengeluaranproyek
    .create(req.body)
    .then((_result) =>
      res.json({ message: "Pengeluaran Proyek berhasil ditambahkan" }),
    )
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.put("/api/pengeluaranproyek", async (req, res) => {
  const _result = await pengeluaranproyek
    .update(req.body)
    .then((_result) =>
      res.json({ message: "Pengeluaran Proyek berhasil diubah" }),
    )
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.delete("/api/pengeluaranproyek", async (req, res) => {
  pengeluaranproyek
    .destroy(req.body)
    .then((_result) =>
      res.json({ message: "Pengeluaran Proyek berhasil dihapus" }),
    )
    .catch((e) => res.status(400).json({ message: e.message }));
});

// produk
const canViewHargaBatas = (req) =>
  ["owner", "super"].includes(req.user?.peran) ||
  (req.user?.rank != null &&
    Number.isFinite(Number(req.user.rank)) &&
    Number(req.user.rank) <= 20);
const canCreateProduk = (req) =>
  req.user?.peran !== "sales" &&
  req.user?.rank != null &&
  Number.isFinite(Number(req.user.rank)) &&
  Number(req.user.rank) <= 20;
app.get("/api/produk", async (req, res) => {
  const list = produk.list(req.query);
  const products = await list;
  res.json(
    products.map(({ hargabatas, hargamodal, ...product }) => ({
      ...product,
      ...(canViewHargaBatas(req) ? { hargabatas } : {}),
      ...(req.user?.peran !== "sales" ? { hargamodal } : {}),
    })),
  );
});
// app.get("/api/kategoriproduk", async (req, res) => {
//   const list = produk.listKategori(req.query);
//   res.json(await list);
// });
app.post("/api/produk", async (req, res) => {
  if (!canCreateProduk(req)) {
    return res.status(403).json({
      success: false,
      message: "Anda tidak memiliki izin untuk menambah produk.",
    });
  }
  const data = { ...req.body };
  data.created_by = req.user?.id_karyawan ?? data.created_by ?? null;
  data.updated_by = req.user?.id_karyawan ?? data.updated_by ?? null;
  data.allowCatalogReactivation = canManageActiveStatus(req);
  if (!canViewHargaBatas(req)) {
    delete data.hargabatas;
    delete data.hargabatas_custom;
  }
  if (data.hargabatas === "") data.hargabatas = null;
  const _result = await produk
    .create(data)
    .then((_result) => res.json({ message: "Produk berhasil ditambahkan" }))
    .catch((e) =>
      res.status(e.statusCode || 400).json({ message: e.message }),
    );
});
app.put("/api/produk", async (req, res) => {
  if (req.user?.peran === "head-sales") {
    return res.status(403).json({
      success: false,
      message: "Anda tidak memiliki izin untuk mengubah produk.",
    });
  }
  const data = { ...req.body };
  data.allowCatalogReactivation = canManageActiveStatus(req);
  if (!canViewHargaBatas(req)) {
    delete data.hargabatas;
    delete data.hargabatas_custom;
  }
  if (data.hargabatas === "") data.hargabatas = null;
  const _result = await produk
    .update({
      ...data,
      updated_by: req.user?.id_karyawan ?? data.updated_by ?? null,
    })
    .then((_result) => res.json({ message: "Data berhasil diubah" }))
    .catch((e) =>
      res.status(e.statusCode || 400).json({ message: e.message }),
    );
});
app.put("/api/transferproduk", async (req, res) => {
  try {
    const result = await produk.transfer(req.body);
    res.json(result);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});
app.delete("/api/produk", async (req, res) => {
  produk
    .destroy({
      ...req.body,
      changed_by: req.user?.id_karyawan ?? req.body.changed_by ?? null,
    })
    .then((_result) => res.json({ message: "Data berhasil dihapus" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});

// produkmasuk
app.get("/api/produkmasuk", async (req, res) => {
  const filters = { ...req.query };
  if (filters.scope === "company") {
    const idPerusahaan = Number(req.user?.id_perusahaan);
    if (!Number.isInteger(idPerusahaan) || idPerusahaan <= 0) {
      return res
        .status(400)
        .json({ message: "Perusahaan pengguna tidak valid." });
    }
    filters.id_perusahaan = idPerusahaan;
  }
  const isStockSummary = filters.summary === "stock";
  delete filters.summary;
  delete filters.scope;
  try {
    const result = isStockSummary
      ? await produkmasuk.stockSummary(filters)
      : await produkmasuk.list(filters);
    res.json(result);
  } catch (error) {
    res.status(error.statusCode || 400).json({ message: error.message });
  }
});
app.post("/api/produkmasuk", async (req, res) => {
  const _result = await produkmasuk
    .create(req.body)
    .then((_result) => res.json({ message: "Produk berhasil ditambahkan" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.put("/api/produkmasuk", async (req, res) => {
  const _result = await produkmasuk
    .update(req.body)
    .then((_result) => res.json({ message: "Data berhasil diubah" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.delete("/api/produkmasuk", async (req, res) => {
  produkmasuk
    .destroy(req.body)
    .then((_result) => res.json({ message: "Data berhasil dihapus" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});

// produkkeluar
app.get("/api/produkkeluar", async (req, res) => {
  const filters = { ...req.query };
  if (filters.scope === "company" || filters.scope === "produkmasuk") {
    const idPerusahaan = Number(req.user?.id_perusahaan);
    if (!Number.isInteger(idPerusahaan) || idPerusahaan <= 0) {
      return res
        .status(400)
        .json({ message: "Perusahaan pengguna tidak valid." });
    }
    if (filters.scope === "produkmasuk") {
      filters.id_perusahaan_produkmasuk = idPerusahaan;
    } else {
      filters.id_perusahaan = idPerusahaan;
    }
  }
  delete filters.scope;
  const list = produkkeluar.list(filters);
  res.json(await list);
});
app.post("/api/produkkeluar", async (req, res) => {
  const _result = await produkkeluar
    .create(req.body)
    .then((_result) => res.json({ message: "Produk berhasil ditambahkan" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.put("/api/produkkeluar", async (req, res) => {
  const _result = await produkkeluar
    .update(req.body)
    .then((_result) => res.json({ message: "Data berhasil diubah" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.delete("/api/produkkeluar", async (req, res) => {
  produkkeluar
    .destroy(req.body)
    .then((_result) => res.json({ message: "Data berhasil dihapus" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});

// proyek
app.get("/api/proyek", async (req, res) => {
  const _list = proyek
    .list({
      ...req.query,
      id_perusahaan: req.user
        ? (req.user.id_perusahaan ?? undefined)
        : req.query.id_perusahaan,
    })
    .then((result) => res.json(result))
    .catch((e) => {
      writeApiLog("handler_error", {
        requestId: req.requestId,
        method: req.method,
        path: req.path,
        errorName: e.name,
        errorCode: e.code,
        errorNumber: e.errno,
        sqlState: e.sqlState,
      });
      res.status(400).json({ message: e.message });
    });
});
app.get("/api/exportpenawaran", async (req, res) => {
  const _list = proyek
    .exportPenawaran(req.query)
    .then((result) => res.json(result))
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.post("/api/proyek", async (req, res) => {
  if (rejectUnauthorizedVerification(req, res)) return;
  const _result = await proyek
    .create({
      ...req.body,
      verified: verifiedForCreate(req),
      created_by: req.user?.id_karyawan ?? null,
      updated_by: req.user?.id_karyawan ?? null,
      lastuser: req.user?.id_karyawan ?? null,
    })
    .then((result) =>
      res.json({
        message: "Proyek berhasil ditambahkan",
        ...result,
      }),
    )
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.put("/api/proyek", async (req, res) => {
  if (rejectUnauthorizedVerification(req, res)) return;
  const _result = await proyek
    .update({
      ...req.body,
      verified: verifiedForCreate(req),
      user: req.user,
      created_by: req.user?.id_karyawan ?? null,
      updated_by: req.user?.id_karyawan ?? null,
      lastuser: req.user?.id_karyawan ?? null,
    })
    .then((_result) => res.json({ message: "Proyek berhasil diubah" }))
    .catch((e) => res.status(e.statusCode || 400).json({ message: e.message }));
});
app.delete("/api/proyek", requireProjectDeleteRole, async (req, res) => {
  proyek
    .destroy(req.body)
    .then((_result) => res.json({ message: "Proyek berhasil dihapus" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.put("/api/updateversiproyek", async (req, res) => {
  const _result = await proyek
    .updateVersion(req.body)
    .then((_result) => res.json({ message: "Versi proyek berhasil diubah" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});

// proyek_keteranganpenawaran
app.get("/api/proyek_keteranganpenawaran", async (req, res) => {
  try {
    const list = await proyek_keteranganpenawaran.list(req.query);
    res.json(list);
  } catch (e) {
    res.status(400).json(e);
  }
});
app.post("/api/proyek_keteranganpenawaran", async (req, res) => {
  const _result = await proyek_keteranganpenawaran
    .create(req.body)
    .then((_result) => res.json({ message: "Data berhasil ditambahkan" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.put("/api/proyek_keteranganpenawaran", async (req, res) => {
  const _result = await proyek_keteranganpenawaran
    .update(req.body)
    .then((_result) => res.json({ message: "Data berhasil diubah" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.delete("/api/proyek_keteranganpenawaran", async (req, res) => {
  proyek_keteranganpenawaran
    .destroy(req.body)
    .then((_result) => res.json({ message: "Data berhasil dihapus" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});

app.get("/api/proyekcatatanklien", async (req, res) => {
  try {
    res.json(await proyekCatatanKlien.list(req.query));
  } catch (error) {
    res.status(error.statusCode || 400).json({ message: error.message });
  }
});
app.post("/api/proyekcatatanklien", async (req, res) => {
  try {
    res.json(
      await proyekCatatanKlien.create({ ...req.body, user: req.user }),
    );
  } catch (error) {
    res.status(error.statusCode || 400).json({ message: error.message });
  }
});
app.put("/api/proyekcatatanklien", async (req, res) => {
  try {
    res.json(
      await proyekCatatanKlien.update({ ...req.body, user: req.user }),
    );
  } catch (error) {
    res.status(error.statusCode || 400).json({ message: error.message });
  }
});
app.delete("/api/proyekcatatanklien", async (req, res) => {
  try {
    res.json(
      await proyekCatatanKlien.destroy({ ...req.body, user: req.user }),
    );
  } catch (error) {
    res.status(error.statusCode || 400).json({ message: error.message });
  }
});

// rekapitulasiproyek
app.get("/api/rekapitulasiproyek", async (req, res) => {
  const list = rekapitulasiproyek.list(req.query);
  res.json(await list);
});
app.get("/api/versirekapitulasiproyek", async (req, res) => {
  const list = rekapitulasiproyek.listVersion(req.query);
  res.json(await list);
});
app.post("/api/rekapitulasiproyek", async (req, res) => {
  const _result = await rekapitulasiproyek
    .create(req.body)
    .then((_result) =>
      res.json({ message: "Rekapitulasi Proyek berhasil ditambahkan" }),
    )
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.post("/api/versibarurekapitulasiproyek", async (req, res) => {
  const _result = await rekapitulasiproyek
    .createNewVersion(req.body)
    .then((_result) => res.json({ message: "Versi baru berhasil ditambahkan" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.put("/api/rekapitulasiproyek", async (req, res) => {
  const _result = await rekapitulasiproyek
    .update(req.body)
    .then((_result) =>
      res.json({ message: "Rekapitulasi Proyek berhasil diubah" }),
    )
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.delete("/api/rekapitulasiproyek", async (req, res) => {
  rekapitulasiproyek
    .destroy(req.body)
    .then((_result) =>
      res.json({ message: "Rekapitulasi Proyek berhasil dihapus" }),
    )
    .catch((e) => res.status(400).json({ message: e.message }));
});

// statuskaryawan
app.get("/api/statuskaryawan", async (req, res) => {
  const list = statuskaryawan.list(req.query);
  res.json(await list);
});
app.post("/api/statuskaryawan", async (req, res) => {
  const _result = await statuskaryawan
    .create(req.body)
    .then((_result) => res.json({ message: "Data berhasil ditambahkan" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.put("/api/statuskaryawan", async (req, res) => {
  const _result = await statuskaryawan
    .update(req.body)
    .then((_result) => res.json({ message: "Data berhasil diubah" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.delete("/api/statuskaryawan", async (req, res) => {
  statuskaryawan
    .destroy(req.body)
    .then((_result) => res.json({ message: "Data berhasil dihapus" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});

// statusproyek
app.get("/api/statusproyek", async (req, res) => {
  try {
    const list = await statusproyek.list(req.query);
    res.json(list);
  } catch (err) {
    const errMsg = err.message;
    console.error("Error :", errMsg);
    res.status(400).json({ message: errMsg });
  }
});
app.post("/api/statusproyek", async (req, res) => {
  try {
    const insertId = await statusproyek.create(req.body);
    res.json({
      message: "Data berhasil ditambahkan",
      insertId,
    });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});
app.put("/api/statusproyek", async (req, res) => {
  try {
    const data = await statusproyek.update(req.body);
    res.json({
      message: "Data berhasil ditambahkan",
      data,
    });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});
app.delete("/api/statusproyek", async (req, res) => {
  try {
    const data = await statusproyek.destroy(req.body);
    res.json({
      message: "Data berhasil ditambahkan",
      data,
    });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// statustodolist
app.get("/api/statustodolist", async (req, res) => {
  const list = statustodolist.list(req.query);
  res.json(await list);
});
app.post("/api/statustodolist", async (req, res) => {
  try {
    const result = await statustodolist.create(req.body);
    res.json({ message: "Data berhasil ditambahkan", data: result });
  } catch (e) {
    res.status(400).json({ message: e.message || "Unknown Error" });
  }
});
app.put("/api/statustodolist", async (req, res) => {
  try {
    const result = await statustodolist.update(req.body);
    res.json({ message: "Data berhasil ditambahkan", data: result });
  } catch (e) {
    res.status(400).json({ message: e.message || "Unknown Error" });
  }
});
app.delete("/api/statustodolist", async (req, res) => {
  try {
    const result = await statustodolist.destroy(req.body);
    res.json({ message: "Data berhasil dihapus", data: result });
  } catch (err) {
    res.status(400).json({ message: err.message || "Unknown Error" });
  }
});

// stok
app.get("/api/stok", async (req, res) => {
  const list = stok.list(req.query);
  res.json(await list);
});
app.post("/api/stok", async (req, res) => {
  const _result = await stok
    .create(req.body)
    .then((_result) => res.json({ message: "Stok berhasil ditambahkan" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.put("/api/stok", async (req, res) => {
  const _result = await stok
    .update(req.body)
    .then((_result) => res.json({ message: "Stok berhasil diubah" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.delete("/api/stok", async (req, res) => {
  stok
    .destroy(req.body)
    .then((_result) => res.json({ message: "Stok berhasil dihapus" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});

// operasionalkantor
app.get("/api/operasionalkantor", async (req, res) => {
  try {
    const list = operasionalkantor.list(req.query);
    res.json(await list);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});
app.post("/api/operasionalkantor", async (req, res) => {
  const _result = await operasionalkantor
    .create(req.body)
    .then((_result) =>
      res.json({ message: "Operasional Kantor berhasil ditambahkan" }),
    )
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.put("/api/operasionalkantor", async (req, res) => {
  const _result = await operasionalkantor
    .update(req.body)
    .then((_result) =>
      res.json({ message: "Operasional Kantor berhasil diubah" }),
    )
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.delete("/api/operasionalkantor", async (req, res) => {
  operasionalkantor
    .destroy(req.body)
    .then((_result) =>
      res.json({ message: "Operasional Kantor berhasil dihapus" }),
    )
    .catch((e) => res.status(400).json({ message: e.message }));
});

//metodepengeluaran
app.get("/api/metodepengeluaran", async (req, res) => {
  const _list = metodepengeluaran
    .list(req.query)
    .then((result) => res.json(result))
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.post("/api/metodepengeluaran", async (req, res) => {
  const _result = await metodepengeluaran
    .create(req.body)
    .then((_result) => res.json({ message: "Produk berhasil ditambahkan" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.put("/api/metodepengeluaran", async (req, res) => {
  const _result = await metodepengeluaran
    .update(req.body)
    .then((_result) => res.json({ message: "Data berhasil diubah" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.delete("/api/metodepengeluaran", async (req, res) => {
  metodepengeluaran
    .destroy(req.body)
    .then((_result) => res.json({ message: "Data berhasil dihapus" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});

// pengeluaran
app.get("/api/pengeluaran", async (req, res) => {
  const list = pengeluaran.list(req.query);
  res.json(await list);
});
app.post("/api/pengeluaran", async (req, res) => {
  const _result = await pengeluaran
    .create(req.body)
    .then((_result) =>
      res.json({ message: "pengeluaran berhasil ditambahkan" }),
    )
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.put("/api/pengeluaran", async (req, res) => {
  const _result = await pengeluaran
    .update(req.body)
    .then((_result) => res.json({ message: "pengeluaran berhasil diubah" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.delete("/api/pengeluaran", async (req, res) => {
  pengeluaran
    .destroy(req.body)
    .then((_result) => res.json({ message: "pengeluaran berhasil dihapus" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});

// vendor
app.get("/api/vendor", async (req, res) => {
  if (
    ([true, 1, "1"].includes(req.query.includeInactive) ||
      [false, 0, "0"].includes(req.query.aktif)) &&
    !canManageActiveStatus(req)
  ) {
    return res.status(403).json({ message: "Akses data non aktif ditolak." });
  }
  const _list = vendor
    .list(req.query)
    .then((result) => res.json(result))
    .catch((e) => res.status(400).json({ message: e.message }));
  // res.json(await list);
});
app.get("/api/hutangvendor", async (req, res) => {
  const list = vendor.hutang(req.query);
  res.json(await list);
});
app.post("/api/vendor", async (req, res) => {
  if (
    [true, 1, "1"].includes(req.body.is_main) &&
    !["owner", "super"].includes(req.user?.peran)
  ) {
    return res.status(403).json({
      message: "Hanya owner atau super yang dapat menandai vendor utama.",
    });
  }
  const _result = await vendor
    .create(req.body)
    .then((_result) => res.json({ message: "vendor berhasil ditambahkan" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.put("/api/transfervendor", async (req, res) => {
  const _result = await vendor
    .transfer(req.body)
    .then((_result) => res.json({ message: "Transfer vendor berhasil" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.put("/api/vendor", async (req, res) => {
  try {
    if (req.body.aktif !== undefined && !canManageActiveStatus(req)) {
      return res.status(403).json({
        message: "Hanya owner atau super yang dapat mengubah status vendor.",
      });
    }
    if (
      req.body.is_main !== undefined &&
      !["owner", "super"].includes(req.user?.peran)
    ) {
      const current = (await vendor.list({ id: req.body.id }))[0];
      const requestedMain = [true, 1, "1"].includes(req.body.is_main);
      const currentMain = [true, 1, "1"].includes(current?.is_main);
      if (currentMain !== requestedMain)
        return res.status(403).json({
          message:
            "Hanya owner atau super yang dapat mengubah penanda vendor utama.",
        });
    }
    const result = await vendor.update(req.body);
    res.json({ message: "Data berhasil ditambahkan", data: result });
  } catch (e) {
    res.status(400).json({ message: e.message || "Unknown Error" });
  }
});
app.put("/api/vendor/deactivate-all", async (req, res) => {
  if (!canManageActiveStatus(req)) {
    return res.status(403).json({
      message: "Hanya owner atau super yang dapat menonaktifkan vendor.",
    });
  }
  try {
    const result = await vendor.deactivateAll({
      updated_by: req.user?.id_karyawan,
    });
    res.json(result);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});
app.delete("/api/vendor", async (req, res) => {
  if (!canManageActiveStatus(req)) {
    return res.status(403).json({
      message: "Hanya owner atau super yang dapat menonaktifkan vendor.",
    });
  }
  vendor
    .destroy({ ...req.body, updated_by: req.user?.id_karyawan })
    .then((_result) => res.json({ message: "vendor berhasil dinonaktifkan" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});

// klien
app.get("/api/klien", async (req, res) => {
  const list = klien.list(req.query);
  res.json(await list);
});
app.post("/api/klien", async (req, res) => {
  const _result = await klien
    .create(req.body)
    .then((_result) => res.json({ message: "klien berhasil ditambahkan" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.put("/api/klien", async (req, res) => {
  const _result = await klien
    .update(req.body)
    .then((_result) => res.json({ message: "klien berhasil diubah" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.delete("/api/klien", async (req, res) => {
  klien
    .destroy(req.body)
    .then((_result) => res.json({ message: "klien berhasil dihapus" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});

// gudang
app.get("/api/gudang", async (req, res) => {
  const list = gudang.list(req.query);
  res.json(await list);
});
app.post("/api/gudang", async (req, res) => {
  const _result = await gudang
    .create(req.body)
    .then((_result) => res.json({ message: "gudang berhasil ditambahkan" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.put("/api/gudang", async (req, res) => {
  const _result = await gudang
    .update(req.body)
    .then((_result) => res.json({ message: "gudang berhasil diubah" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.delete("/api/gudang", async (req, res) => {
  gudang
    .destroy(req.body)
    .then((_result) => res.json({ message: "gudang berhasil dihapus" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});

// pengeluaranperusahaan
app.get("/api/pengeluaranperusahaan", async (req, res) => {
  const list = pengeluaranperusahaan.list(req.query);
  res.json(await list);
});
app.post("/api/pengeluaranperusahaan", async (req, res) => {
  const _result = await pengeluaranperusahaan
    .create(req.body)
    .then((_result) =>
      res.json({ message: "pengeluaranperusahaan berhasil ditambahkan" }),
    )
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.put("/api/pengeluaranperusahaan", async (req, res) => {
  const _result = await pengeluaranperusahaan
    .update(req.body)
    .then((_result) =>
      res.json({ message: "pengeluaranperusahaan berhasil diubah" }),
    )
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.delete("/api/pengeluaranperusahaan", async (req, res) => {
  pengeluaranperusahaan
    .destroy(req.body)
    .then((_result) =>
      res.json({ message: "pengeluaranperusahaan berhasil dihapus" }),
    )
    .catch((e) => res.status(400).json({ message: e.message }));
});

// subproyek
app.get("/api/subproyek", async (req, res) => {
  const list = subproyek.list(req.query);
  res.json(await list);
});
app.post("/api/subproyek", async (req, res) => {
  const _result = await subproyek
    .create(req.body)
    .then((_result) => res.json({ message: "subproyek berhasil ditambahkan" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.put("/api/subproyek", async (req, res) => {
  const _result = await subproyek
    .update(req.body)
    .then((_result) => res.json({ message: "subproyek berhasil diubah" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.post("/api/subproyek/reorder", async (req, res) => {
  subproyek
    .reorder(req.body)
    .then((_result) => res.json({ message: "urutan subproyek berhasil diubah" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.delete("/api/subproyek", async (req, res) => {
  subproyek
    .destroy(req.body)
    .then((_result) => res.json({ message: "subproyek berhasil dihapus" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});

// user
app.get("/api/user", async (req, res) => {
  const list = user.list(req.query);
  res.json(await list);
});
app.post("/api/user", async (req, res) => {
  const _result = await user
    .create({ ...req.body, actor: req.user })
    .then((_result) => res.json({ message: "user berhasil ditambahkan" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.put("/api/user", async (req, res) => {
  const _result = await user
    .update({ ...req.body, actor: req.user })
    .then((_result) => res.json({ message: "user berhasil diubah" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});
const changeUsername = createUsernameChangeService({
  changeUsername: user.changeUsername,
});
app.put("/api/user/username", async (req, res) => {
  try {
    const result = await changeUsername({
      user: req.user,
      username: req.body?.username,
      currentPassword: req.body?.currentPassword,
    });
    res.json({
      message: "Username berhasil diubah",
      ...result,
    });
  } catch (error) {
    const statusCode =
      error.code === "USERNAME_TAKEN" ? 409 : error.statusCode || 400;
    res.status(statusCode).json({ message: error.message });
  }
});
app.delete("/api/user", async (req, res) => {
  user
    .destroy({ ...req.body, actor: req.user })
    .then((_result) => res.json({ message: "user berhasil dihapus" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.get("/api/user/settings", async (req, res) => {
  userSettings
    .get(req.user.id)
    .then((settings) => res.json(settings))
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.put("/api/user/settings", async (req, res) => {
  try {
    if (Object.hasOwn(req.body, "mode_interaksi_baris_tabel")) {
      await userSettings.update(
        req.user.id,
        req.body.mode_interaksi_baris_tabel,
      );
    }
    if (Object.hasOwn(req.body, "default_operasional_kantor_id_coa")) {
      await userSettings.updateDefaultOperasionalKantorCoa(
        req.user.id,
        req.body.default_operasional_kantor_id_coa,
      );
    }
    if (Object.hasOwn(req.body, "default_operasional_produksi_id_coa")) {
      await userSettings.updateDefaultOperasionalProduksiCoa(
        req.user.id,
        req.body.default_operasional_produksi_id_coa,
      );
    }
    if (Object.hasOwn(req.body, "default_produk_masuk_id_coa")) {
      await userSettings.updateDefaultProdukMasukCoa(
        req.user.id,
        req.body.default_produk_masuk_id_coa,
      );
    }
    res.json(await userSettings.get(req.user.id));
  } catch (e) {
    res.status(400).json({ message: e.message });
  }
});

// kategoriproduk
app.get("/api/kategoriproduk", async (req, res) => {
  if (
    ([true, 1, "1"].includes(req.query.includeInactive) ||
      [false, 0, "0"].includes(req.query.aktif)) &&
    !canManageActiveStatus(req)
  ) {
    return res.status(403).json({ message: "Akses data non aktif ditolak." });
  }
  const list = kategoriproduk.list(req.query);
  res.json(await list);
});
app.post("/api/kategoriproduk", async (req, res) => {
  if (["sales", "head-sales"].includes(req.user?.peran)) {
    return res.status(403).json({
      message: "Sales tidak memiliki izin untuk menambah kategori produk.",
    });
  }
  const _result = await kategoriproduk
    .create({
      ...req.body,
      allowReactivate: canManageActiveStatus(req),
    })
    .then((_result) =>
      res.json({ message: "kategoriproduk berhasil ditambahkan" }),
    )
    .catch((e) =>
      res.status(e.statusCode || 400).json({ message: e.message }),
    );
});
app.put("/api/transferkategoriproduk", async (req, res) => {
  const _result = await kategoriproduk
    .transfer(req.body)
    .then((_result) => res.json({ message: "kategoriproduk berhasil diubah" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.put("/api/kategoriproduk", async (req, res) => {
  if (req.body.aktif !== undefined && !canManageActiveStatus(req)) {
    return res.status(403).json({
      message:
        "Hanya owner atau super yang dapat mengubah status kategori produk.",
    });
  }
  const _result = await kategoriproduk
    .update(req.body)
    .then((_result) => res.json({ message: "kategoriproduk berhasil diubah" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.put("/api/kategoriproduk/deactivate-all", async (req, res) => {
  if (!canManageActiveStatus(req)) {
    return res.status(403).json({
      message:
        "Hanya owner atau super yang dapat menonaktifkan kategori produk.",
    });
  }
  try {
    const result = await kategoriproduk.deactivateAll();
    res.json(result);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});
app.delete("/api/kategoriproduk", async (req, res) => {
  kategoriproduk
    .destroy(req.body)
    .then((_result) => res.json({ message: "kategoriproduk berhasil dihapus" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});

// subkategoriproduk
app.get("/api/subkategoriproduk", async (req, res) => {
  const list = subkategoriproduk.list(req.query);
  res.json(await list);
});
app.post("/api/subkategoriproduk", async (req, res) => {
  const _result = await subkategoriproduk
    .create(req.body)
    .then((_result) =>
      res.json({ message: "subkategoriproduk berhasil ditambahkan" }),
    )
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.put("/api/subkategoriproduk", async (req, res) => {
  const _result = await subkategoriproduk
    .update(req.body)
    .then((_result) =>
      res.json({ message: "subkategoriproduk berhasil diubah" }),
    )
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.delete("/api/subkategoriproduk", async (req, res) => {
  subkategoriproduk
    .destroy(req.body)
    .then((_result) =>
      res.json({ message: "subkategoriproduk berhasil dihapus" }),
    )
    .catch((e) => res.status(400).json({ message: e.message }));
});

// merek
app.get("/api/merek", async (req, res) => {
  if (
    ([true, 1, "1"].includes(req.query.includeInactive) ||
      [false, 0, "0"].includes(req.query.aktif)) &&
    !canManageActiveStatus(req)
  ) {
    return res.status(403).json({ message: "Akses data non aktif ditolak." });
  }
  const list = merek.list(req.query);
  res.json(await list);
});
app.post("/api/merek", async (req, res) => {
  if (["sales", "head-sales"].includes(req.user?.peran)) {
    return res.status(403).json({
      message: "Sales tidak memiliki izin untuk menambah merek.",
    });
  }
  const _result = await merek
    .create({
      ...req.body,
      allowReactivate: canManageActiveStatus(req),
    })
    .then((_result) => res.json({ message: "merek berhasil ditambahkan" }))
    .catch((e) =>
      res.status(e.statusCode || 400).json({ message: e.message }),
    );
});
app.put("/api/transfermerek", async (req, res) => {
  const _result = await merek
    .transfer(req.body)
    .then((_result) => res.json({ message: "merek berhasil diubah" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.put("/api/merek", async (req, res) => {
  if (req.body.aktif !== undefined && !canManageActiveStatus(req)) {
    return res.status(403).json({
      message: "Hanya owner atau super yang dapat mengubah status merek.",
    });
  }
  const _result = await merek
    .update(req.body)
    .then((_result) => res.json({ message: "merek berhasil diubah" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});
app.put("/api/merek/deactivate-all", async (req, res) => {
  if (!canManageActiveStatus(req)) {
    return res.status(403).json({
      message: "Hanya owner atau super yang dapat menonaktifkan merek.",
    });
  }
  try {
    const result = await merek.deactivateAll();
    res.json(result);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});
app.delete("/api/merek", async (req, res) => {
  merek
    .destroy(req.body)
    .then((_result) => res.json({ message: "merek berhasil dihapus" }))
    .catch((e) => res.status(400).json({ message: e.message }));
});

// todolist
app.get("/api/todolist", async (req, res) => {
  try {
    const list = todolist.list(req.query);
    res.json(await list);
  } catch (err) {
    console.error("Error : ", err);
    res.status(400).json({ message: err.message });
  }
});
app.post("/api/todolist", async (req, res) => {
  try {
    const result = await todolist.create(req.body);
    res.json({ message: "Data berhasil ditambahkan", data: result });
  } catch (e) {
    res.status(400).json({ message: e.message || "Unknown Error" });
  }
});
app.put("/api/todolist", async (req, res) => {
  try {
    const result = await todolist.update(req.body);
    res.json({ message: "Data berhasil diubah", data: result });
  } catch (e) {
    res.status(400).json({ message: e.message || "Unknown Error" });
  }
});
app.delete("/api/todolist", async (req, res) => {
  try {
    const result = await todolist.destroy(req.body);
    res.json({ message: "Data berhasil dihapus", data: result });
  } catch (err) {
    res.status(400).json({ message: err.message || "Unknown Error" });
  }
});

app.use(errorMiddleware);

app.listen(port, "127.0.0.1", () => {
  console.log(`ERP app listening on port ${port}`);
});
