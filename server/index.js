import { createApp } from './app.js';
const port = process.argv[2] || process.env.PORT || 3001;
createApp().listen(port, () => console.log(`Jersey Studio: http://localhost:${port}`));
