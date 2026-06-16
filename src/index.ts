import Fastify from 'fastify';

const fastify = Fastify({ logger: true });

/* eslint-disable-next-line @typescript-eslint/no-unused-vars */
fastify.get('/', async (_request, reply) => {
  return { hello: 'world' };
});

const start = async () => {
  try {
    await fastify.listen({ port: parseInt(process.env.PORT) || 3000 });
    fastify.log.info(`Server listening on ${fastify.server.address()}`);
  } catch (err) {
    fastify.log.error(err);
    process.exit(1);
  }
};

start();
