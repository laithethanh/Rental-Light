import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Application } from 'express';
import { appConfig } from './config/appConfig';
import { errorHandler } from './middleware/errorHandler';
import { notFoundHandler } from './middleware/notFoundHandler';
import { requestLogger } from './middleware/requestLogger.middleware';
import routes from './routes';

export const createApp = (): Application => {
  const app = express();

  app.set('trust proxy', appConfig.trustProxy);
  app.use(requestLogger);
  app.use(
    cors({
      origin: appConfig.corsOrigin,
      credentials: appConfig.corsOrigin !== '*' && appConfig.corsCredentials,
    }),
  );
  app.use(cookieParser());
  app.use(express.json({ limit: appConfig.jsonLimit }));
  app.use(express.urlencoded({ extended: false, limit: appConfig.jsonLimit }));

  app.use('/api', routes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
};
