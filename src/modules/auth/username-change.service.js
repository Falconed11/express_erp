import jwt from "jsonwebtoken";

const createHttpError = (statusCode, message) =>
  Object.assign(new Error(message), { statusCode });

export const createUsernameChangeService =
  ({
    changeUsername,
    secret = process.env.JWT_SECRET,
    signToken = jwt.sign,
  } = {}) =>
  async ({ user, username, currentPassword }) => {
    if (!user?.id) {
      throw createHttpError(401, "Sesi pengguna tidak tersedia.");
    }

    const result = await changeUsername({
      id: user.id,
      username,
      currentPassword,
    });

    const token = signToken(
      { ...user, username: result.username },
      secret,
    );

    return { username: result.username, token };
  };
