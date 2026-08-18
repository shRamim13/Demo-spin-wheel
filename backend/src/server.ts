import Hapi from '@hapi/hapi';
import mongoose from 'mongoose';
import { graphql } from 'graphql';
import { schema } from './graphql/typeDefs';
import resolvers from './graphql/resolvers';
import { config } from './config/index';
import { cycleService } from './services/cycleService';
import { dailyReset } from './jobs/dailyReset';

async function start() {
  await mongoose.connect(config.MONGO_URI, { serverSelectionTimeoutMS: 5000 });
  console.log(`[mongo] connected: ${config.MONGO_URI}`);
  await mongoose.connection.syncIndexes().catch((e) => console.warn('[mongo] syncIndexes:', e.message));
  const expired = await cycleService.sweepExpired();
  console.log(`[boot] swept ${expired} expired rewards`);

  const server = Hapi.server({ port: config.PORT, host: '0.0.0.0' });

  server.route({
    method: 'POST',
    path: '/graphql',
    handler: async (request) => {
      const payload = request.payload as { query?: string; variables?: Record<string, unknown>; operationName?: string } | undefined;
      const contextValue = { ip: request.info.remoteAddress };
      return graphql({
        schema,
        source: payload?.query || '',
        rootValue: { ...(resolvers.Query || {}), ...(resolvers.Mutation || {}) },
        variableValues: payload?.variables,
        operationName: payload?.operationName,
        contextValue
      });
    }
  });

  server.route({
    method: 'GET',
    path: '/health',
    handler: () => ({ ok: true, mongo: mongoose.connection.readyState === 1 })
  });

  await server.start();
  console.log(`[server] running on http://0.0.0.0:${config.PORT}/graphql`);

  scheduleDailyReset();
}

function scheduleDailyReset() {
  const now = new Date();
  const next = new Date(now);
  next.setHours(24, 0, 0, 0);
  setTimeout(async () => {
    try {
      await dailyReset();
    } catch (e) {
      console.error('[dailyReset]', e);
    }
    scheduleDailyReset();
  }, next.getTime() - now.getTime());
}

start().catch((e) => {
  console.error('[boot]', e);
  process.exit(1);
});
