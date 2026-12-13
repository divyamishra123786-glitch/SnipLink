const { createApp } = require('./src/app');
const { getConfig } = require('./src/config');

const config = getConfig();
const app = createApp(config);

const server = app.listen(config.port, () => {
  const displayUrl = config.baseUrl || `http://localhost:${config.port}`;
  console.log(`SnipLink server listening on ${displayUrl} (port ${config.port})`);
});

function shutdown(signal) {
  console.log(`\nReceived ${signal}. Shutting down SnipLink...`);
  server.close(() => {
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
