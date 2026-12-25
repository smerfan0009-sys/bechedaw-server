require('./src/config/db.ts').connectDB().then(() => {
  console.log('DB connected successfully');
}).catch(e => {
  console.error('DB error:', e.message);
});
