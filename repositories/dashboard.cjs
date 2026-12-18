const connection = require("./db.cjs");
const sumPenawaran = ({ startdate, enddate, swasta, versi }) => {
  const conditions = ["tanggal>=?", "tanggal<=?"];
  const values = [startdate, enddate];
  if (swasta) {
    conditions.push("swasta=?");
    values.push(swasta);
  }
  if (versi) {
    conditions.push("versi=?");
    values.push(versi);
  }
  const sql = `Select count(*) total from proyek p left join instansi i on p.id_instansi=i.id where ${conditions.join(" and ")}`;
  return new Promise((resolve, _reject) => {
    connection.query(sql, values, (err, res) => {
      if (!res) res = [];
      resolve(res);
    });
  });
};

module.exports = { sumPenawaran };
