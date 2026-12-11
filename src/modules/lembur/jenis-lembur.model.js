import { generateStandardCRUDModel } from "../default/default.model.js";
import db from "../../config/knex.js";

const model = generateStandardCRUDModel({
  tableName: "jenis_lembur",
  extraAllowedFieldsForCreate: ["upah_per_jam"],
  extraAllowedFieldsForUpdate: ["upah_per_jam"],
  customModel: {
    async isInUse(id) {
      return Boolean(
        await db("lembur").select("id").where("id_jenis_lembur", id).first(),
      );
    },
  },
});

export default model;
