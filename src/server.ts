import app, { notifyHistoryClients } from './app';
import { getServerConfig } from './config';
import { watchHistory } from './historyStore';

const serverConfig = getServerConfig();
const PORT = serverConfig.port;

// Start Server
app.listen(PORT, () => {
  console.log(`API Checker Backend running on http://localhost:${PORT}`);
  console.log(`Test endpoint: POST http://localhost:${PORT}/api/analyze`);
  console.log(`Inspect endpoint: POST http://localhost:${PORT}/api/inspect`);
  console.log(`History endpoint: GET http://localhost:${PORT}/api/history/tree`);
  watchHistory(notifyHistoryClients).catch((error) => {
    console.error('History watcher failed:', error);
  });
});
