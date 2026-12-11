export async function up(knex) {
  await knex.raw("DROP TABLE IF EXISTS lembur");

  await knex.raw(`
    CREATE TABLE jenis_lembur (
      id INT NOT NULL AUTO_INCREMENT,
      nama VARCHAR(100) NOT NULL,
      upah_per_jam DECIMAL(15, 2) NOT NULL,
      aktif TINYINT(1) NOT NULL DEFAULT 1,
      keterangan VARCHAR(200) NOT NULL DEFAULT '',
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      created_by INT NULL,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,
      updated_by INT NULL,
      PRIMARY KEY (id),
      UNIQUE KEY unique_nama (nama),
      KEY idx_jenis_lembur_created_by (created_by),
      KEY idx_jenis_lembur_updated_by (updated_by),
      CONSTRAINT fk_jenis_lembur_created_by
        FOREIGN KEY (created_by) REFERENCES karyawan (id)
        ON UPDATE CASCADE ON DELETE SET NULL,
      CONSTRAINT fk_jenis_lembur_updated_by
        FOREIGN KEY (updated_by) REFERENCES karyawan (id)
        ON UPDATE CASCADE ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
  `);

  await knex.raw(`
    CREATE TABLE lembur (
      id INT NOT NULL AUTO_INCREMENT,
      id_karyawan INT NOT NULL,
      id_proyek INT NULL,
      id_jenis_lembur INT NOT NULL,
      start_at DATETIME NOT NULL,
      end_at DATETIME NOT NULL,
      upah_per_jam DECIMAL(15, 2) NOT NULL,
      aktif TINYINT(1) NOT NULL DEFAULT 1,
      keterangan VARCHAR(500) NOT NULL DEFAULT '',
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      created_by INT NULL,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,
      updated_by INT NULL,
      PRIMARY KEY (id),
      KEY idx_lembur_id_karyawan (id_karyawan),
      KEY idx_lembur_id_proyek (id_proyek),
      KEY idx_lembur_id_jenis_lembur (id_jenis_lembur),
      KEY idx_lembur_start_at (start_at),
      KEY idx_lembur_created_by (created_by),
      KEY idx_lembur_updated_by (updated_by),
      CONSTRAINT fk_lembur_id_karyawan
        FOREIGN KEY (id_karyawan) REFERENCES karyawan (id)
        ON UPDATE CASCADE ON DELETE RESTRICT,
      CONSTRAINT fk_lembur_id_proyek
        FOREIGN KEY (id_proyek) REFERENCES proyek (id)
        ON UPDATE CASCADE ON DELETE SET NULL,
      CONSTRAINT fk_lembur_id_jenis_lembur
        FOREIGN KEY (id_jenis_lembur) REFERENCES jenis_lembur (id)
        ON UPDATE CASCADE ON DELETE RESTRICT,
      CONSTRAINT fk_lembur_created_by
        FOREIGN KEY (created_by) REFERENCES karyawan (id)
        ON UPDATE CASCADE ON DELETE SET NULL,
      CONSTRAINT fk_lembur_updated_by
        FOREIGN KEY (updated_by) REFERENCES karyawan (id)
        ON UPDATE CASCADE ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
  `);
}

export async function down(knex) {
  await knex.raw("DROP TABLE IF EXISTS lembur");
  await knex.raw("DROP TABLE IF EXISTS jenis_lembur");
  await knex.raw(`
    CREATE TABLE lembur (
      id INT(1) NOT NULL AUTO_INCREMENT,
      id_karyawan INT(1) NOT NULL,
      id_proyek INT(1) NOT NULL,
      durasi INT(1) NOT NULL,
      harga INT(1) NOT NULL,
      keterangan VARCHAR(300) NOT NULL,
      tanggal DATE DEFAULT NULL,
      lastupdate DATETIME DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,
      lastuser INT(1) DEFAULT NULL,
      manualinput SMALLINT(1) DEFAULT 0,
      inputcode VARCHAR(21) DEFAULT '0',
      PRIMARY KEY (id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
  `);
}
