import type { Request } from 'express';
import type { RequestContext } from '../services/session.service';

export const getRequestContext = (req: Request): RequestContext => ({
  ipAddress: req.ip?.slice(0, 45) ?? null,
  userAgent: req.get('user-agent')?.slice(0, 255) ?? null,
});
