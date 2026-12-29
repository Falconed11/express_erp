const MANAGER_ROLES = new Set(["admin", "super", "owner"]);

export const requireLemburManager = (req, res, next) => {
  if (!MANAGER_ROLES.has(req.user?.peran)) {
    return res.status(403).json({
      success: false,
      message: "Anda tidak memiliki akses untuk mengelola lembur.",
    });
  }
  return next();
};
