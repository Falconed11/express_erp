import jwt from "jsonwebtoken";
import { getCurrentAuthContext } from "../modules/auth/auth.model.js";

const _parseCookieToken = (cookieHeader) => {
  if (!cookieHeader) return null;

  const cookies = cookieHeader.split(";").reduce((acc, cookie) => {
    const [name, ...rest] = cookie.trim().split("=");
    acc[name] = decodeURIComponent(rest.join("="));
    return acc;
  }, {});

  return (
    cookies.token || cookies.jwt || cookies.authToken || cookies.authorization
  );
};

export const createVerifyToken = ({
  loadAuthContext = getCurrentAuthContext,
  verify = jwt.verify,
  getSecret = () => process.env.JWT_SECRET,
} = {}) => async (req, res, next) => {
  const authHeaderToken = req.headers.authorization?.split(" ")[1];
  const cookieToken = req.cookies?.["expressToken"];
  const token = authHeaderToken || cookieToken;

  if (!token) {
    console.log("Token not found in request");
    return res
      .status(401)
      .json({ success: false, message: "Token tidak ditemukan" });
  }

  let decoded;
  try {
    decoded = verify(token, getSecret());
  } catch (err) {
    if (err.name === "TokenExpiredError") {
      console.log("Token has expired");
      return res
        .status(401)
        .json({ success: false, message: "Token telah kadaluarsa" });
    }

    console.log("Invalid token");
    return res
      .status(401)
      .json({ success: false, message: "Token tidak valid" });
  }

  let authContext;
  try {
    authContext = await loadAuthContext(decoded.id, decoded.peran);
  } catch (error) {
    console.error("Authentication state lookup failed:", error);
    return res.status(503).json({
      success: false,
      message: "Autentikasi sementara tidak tersedia",
    });
  }

  const { account, assignedRoles, activeRole } = authContext ?? {};
  if (!account || !activeRole || !assignedRoles?.length) {
    return res
      .status(401)
      .json({ success: false, message: "Token tidak valid" });
  }

  const isSuperAccount = account.primaryRole === "super";
  const canSwitchRole = isSuperAccount && decoded.can_switch_role === true;
  if (!assignedRoles.includes(decoded.peran) && !canSwitchRole) {
    return res
      .status(401)
      .json({ success: false, message: "Token tidak valid" });
  }

  req.user = {
    ...decoded,
    username: account.username,
    id_karyawan: account.idKaryawan,
    peran: activeRole.name,
    rank: activeRole.rank,
    keteranganperan: activeRole.description,
    assigned_roles: assignedRoles,
    can_switch_role: canSwitchRole,
    requires_role_selection: !isSuperAccount && assignedRoles.length > 1,
  };
  return next();
};

const verifyToken = createVerifyToken();

export default verifyToken;
