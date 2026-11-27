import { verifyAccessToken } from "../utils/tokens.js";

export function UserAuth(req, res, next) {
  const authHeader = req.headers.authorization || "";
  const [scheme, token] = authHeader.split(" ");

  if (scheme !== "Bearer" || !token) {
    return res.status(401).json({ message: "Giriş yapmanız gerekmektedir.", error: "AUTH_REQUIRED" });
  }

  try {
    const decoded = verifyAccessToken(token);
    const userId = decoded.userId || decoded.sub;

    if (!userId) {
      return res.status(401).json({ message: "Geçersiz oturum anahtarı.", error: "AUTH_REQUIRED" });
    }

    req.user = {
      userId: String(userId),
      email: decoded.email,
      role: decoded.role || "customer",
    };

    return next();
  } catch (error) {
    const isExpired = error instanceof Error && error.message.includes("expired");
    return res.status(401).json({
      message: isExpired ? "Oturum süreniz doldu. Lütfen tekrar giriş yapın." : "Geçersiz oturum anahtarı.",
      error: isExpired ? "TOKEN_EXPIRED" : "AUTH_REQUIRED",
    });
  }
}

export function AdminAuth(req, res, next) {
  UserAuth(req, res, () => {
    if (req.user?.role !== "admin") {
      return res.status(403).json({
        message: "Bu işlem için admin yetkisi gerekmektedir.",
        error: "FORBIDDEN",
      });
    }
    return next();
  });
}
