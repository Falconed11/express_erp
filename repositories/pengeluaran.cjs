const connection = require("./db.cjs");

const table = "pengeluaran";

const list = () => {
  const sql = `Select * From ${table}`;
  return new Promise((resolve, _reject) => {
    connection.query(sql, (err, res) => {
      if (!res) res = [];
      resolve(res);
    });
  });
};

const create = ({
  id_karyawan,
  id_proyek,
  id_kategori,
  tanggal,
  harga,
  keterangan,
}) => {
  const sql = `insert into ${table} (id_karyawan, id_proyek, id_kategori, tanggal, harga, keterangan) values (?,?,?,?,?,?)`;
  return new Promise((resolve, reject) => {
    connection.query(sql, [id_karyawan, id_proyek, id_kategori, tanggal, harga, keterangan], (err, res) => {
      if (err) reject(err);
      resolve(res);
    });
  });
};

const update = ({
  id,
  id_karyawan,
  id_proyek,
  id_kategori,
  tanggal,
  harga,
  keterangan,
}) => {
  const sql = `update ${table} set id_karyawan=?, id_proyek=?, id_kategori=?, tanggal=?, harga=?, keterangan=? where id=?`;
  return new Promise((resolve, reject) => {
    connection.query(sql, [id_karyawan, id_proyek, id_kategori, tanggal, harga, keterangan, id], (err, res) => {
      if (err) reject(err);
      resolve(res);
    });
  });
};

const destroy = ({ id }) => {
  const sql = `delete from ${table} where id=?`;
  return new Promise((resolve, reject) => {
    connection.query(sql, [id], (err, res) => {
      if (err) reject(err);
      resolve(res);
    });
  });
};

module.exports = { list, create, update, destroy };
