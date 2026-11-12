export interface AuthContext {
  userId: number;
  sessionId: number;
  tokenId: string;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}
