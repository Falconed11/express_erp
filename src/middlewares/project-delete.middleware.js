const PROJECT_DELETE_ROLES = new Set(["owner", "super"]);

export const requireProjectDeleteRole = (req, res, next) => {
  if (PROJECT_DELETE_ROLES.has(req.user?.peran)) {
    return next();
  }

  return res.status(403).json({
    message: "Hanya owner atau super yang dapat menghapus proyek.",
  });
};
