// Runs the API against a throwaway in-memory MongoDB so you can try the app
// without installing MongoDB. Data is lost when this process stops.
require('dotenv').config();
const { MongoMemoryServer } = require('mongodb-memory-server');

(async () => {
  const mongo = await MongoMemoryServer.create();
  process.env.MONGO_URI = mongo.getUri('barangay_track');
  process.env.SEED_ON_START = 'true';
  console.log(`In-memory MongoDB ready at ${process.env.MONGO_URI}`);

  const shutdown = async () => {
    await mongo.stop();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  require('./server');
})().catch((err) => {
  console.error('Could not start in-memory MongoDB:', err);
  process.exit(1);
});
