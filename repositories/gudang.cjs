const connection = require("./db.cjs");

const table = "gudang";

const list = () => {
  const sql = `Select * From ${table}`;
  return new Promise((resolve, _reject) => {
    connection.query(sql, (err, res) => {
      if (!res) res = [];
      resolve(res);
    });
  });
};

const create = ({ nama, alamat }) => {
  const sql = `insert into ${table} (nama, alamat) values (?,?)`;
  return new Promise((resolve, reject) => {
    connection.query(sql, [nama, alamat], (err, res) => {
      if (err) reject(err);
      resolve(res);
    });
  });
};

const update = ({ id, nama, alamat }) => {
  const sql = `update ${table} set nama=?, alamat=? where id=?`;
  return new Promise((resolve, reject) => {
    connection.query(sql, [nama, alamat, id], (err, res) => {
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
