import { createHash, randomBytes, randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../../config/env.js';
import type { CodigoRol } from '../../types/express.js';

export interface AccessToken {
  accessToken: string;
  expiraEn: Date;
}

export function firmarAccessToken(idUsuario: number, rol: CodigoRol): AccessToken {
  const accessToken = jwt.sign({ rol }, env.JWT_ACCESS_SECRET, {
    algorithm: 'HS256',
    subject: String(idUsuario),
    expiresIn: env.JWT_ACCESS_TTL as jwt.SignOptions['expiresIn'],
  });
  const { exp } = jwt.decode(accessToken) as { exp: number };
  return { accessToken, expiraEn: new Date(exp * 1000) };
}

export function verificarAccessToken(token: string): jwt.JwtPayload {
  return jwt.verify(token, env.JWT_ACCESS_SECRET, { algorithms: ['HS256'] }) as jwt.JwtPayload;
}

/** Refresh token opaco: 32 bytes aleatorios. En la BD solo se guarda su SHA-256. */
export function nuevoRefreshToken(): { token: string; hash: Buffer; expiraEn: Date } {
  const token = randomBytes(32).toString('base64url');
  return {
    token,
    hash: hashRefreshToken(token),
    expiraEn: new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 24 * 3_600_000),
  };
}

export function hashRefreshToken(token: string): Buffer {
  return createHash('sha256').update(token).digest();
}

export const nuevaFamilia = (): string => randomUUID();
