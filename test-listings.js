const { connectDB } = require('./src/config/db.js');

connectDB()
  .then(async (db) => {
    const listings = await db.collection('listings').find({}).limit(3).toArray();
    console.log('Listings:', JSON.stringify(listings, null, 2));
  })
  .catch((e) => console.error('Error:', e.message));
