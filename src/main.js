const { app, BrowserWindow, ipcMain, dialog, shell, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const http = require('http');
const os = require('os');

app.commandLine.appendSwitch('lang', 'pt-BR');
// pasta própria de dados (%APPDATA%\TexManager no Windows)
if (app.isPackaged) app.setPath('userData', path.join(app.getPath('appData'), 'TexManager'));
const dataFile = () => path.join(app.getPath('userData'), 'tex-manager-dados.json');
let mainWin = null;

function readData() {
  try { return JSON.parse(fs.readFileSync(dataFile(), 'utf8')); }
  catch (e) {
    try { return JSON.parse(fs.readFileSync(dataFile() + '.bak', 'utf8')); } catch (_) { return null; }
  }
}

function writeData(data) {
  const f = dataFile();
  fs.mkdirSync(path.dirname(f), { recursive: true });
  if (fs.existsSync(f)) fs.copyFileSync(f, f + '.bak');
  const tmp = f + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmp, f);
  return true;
}

function createWindow() {
  mainWin = new BrowserWindow({
    width: 1320, height: 860, minWidth: 1024, minHeight: 680,
    backgroundColor: '#1a1310', title: 'Tex Manager',
    icon: path.join(__dirname, 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false }
  });
  Menu.setApplicationMenu(null);
  mainWin.loadFile(path.join(__dirname, 'index.html'));
  mainWin.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  mainWin.on('closed', () => { mainWin = null; });
}

ipcMain.handle('data:load', () => readData());
ipcMain.handle('data:save', (_e, data) => writeData(data));
ipcMain.handle('data:path', () => dataFile());
ipcMain.handle('file:save', async (_e, { defaultName, content, filters }) => {
  const r = await dialog.showSaveDialog({ defaultPath: path.join(app.getPath('documents'), defaultName), filters });
  if (r.canceled || !r.filePath) return null;
  fs.writeFileSync(r.filePath, content, 'utf8');
  return r.filePath;
});
ipcMain.handle('file:open', async (_e, { filters }) => {
  const r = await dialog.showOpenDialog({ properties: ['openFile'], filters });
  if (r.canceled || !r.filePaths[0]) return null;
  return fs.readFileSync(r.filePaths[0], 'utf8');
});
ipcMain.handle('data:openFolder', () => shell.showItemInFolder(dataFile()));

// ---- PDF ----
ipcMain.handle('pdf:save', async (_e, { html, defaultName }) => {
  const r = await dialog.showSaveDialog({ defaultPath: path.join(app.getPath('documents'), defaultName || 'relatorio.pdf'), filters: [{ name: 'PDF', extensions: ['pdf'] }] });
  if (r.canceled || !r.filePath) return null;
  const tmp = path.join(os.tmpdir(), `tex-rel-${Date.now()}.html`);
  fs.writeFileSync(tmp, html, 'utf8');
  const w = new BrowserWindow({ show: false, webPreferences: { javascript: false } });
  try {
    await w.loadFile(tmp);
    const pdf = await w.webContents.printToPDF({ pageSize: 'A4', printBackground: true, margins: { top: 0.5, bottom: 0.5, left: 0.5, right: 0.5 } });
    fs.writeFileSync(r.filePath, pdf);
  } finally { w.destroy(); try { fs.unlinkSync(tmp); } catch (_) {} }
  shell.openPath(r.filePath);
  return r.filePath;
});

// ---- backup automático ----
ipcMain.handle('folder:pick', async () => {
  const r = await dialog.showOpenDialog({ properties: ['openDirectory', 'createDirectory'] });
  return r.canceled ? null : r.filePaths[0];
});
ipcMain.handle('backup:write', (_e, { pasta, content }) => {
  if (!pasta || !fs.existsSync(pasta)) throw new Error('pasta não encontrada');
  const nome = `tex-manager-backup-${new Date().toISOString().slice(0, 10)}.json`;
  const f = path.join(pasta, nome);
  fs.writeFileSync(f, content, 'utf8');
  const antigos = fs.readdirSync(pasta).filter((n) => /^tex-manager-backup-\d{4}-\d{2}-\d{2}\.json$/.test(n)).sort().reverse().slice(10);
  antigos.forEach((n) => { try { fs.unlinkSync(path.join(pasta, n)); } catch (_) {} });
  return f;
});

// ---- acesso pelo celular (rede local) ----
let server = null; let serverToken = '';
const PORTA = 8787;
function ipsLocais() {
  const out = [];
  Object.values(os.networkInterfaces()).forEach((l) => (l || []).forEach((i) => { if (i.family === 'IPv4' && !i.internal) out.push(i.address); }));
  return out.sort((a, b) => (/^192\.168\./.test(b) ? 1 : 0) - (/^192\.168\./.test(a) ? 1 : 0));
}
function chamarRenderer(js) {
  if (!mainWin) return Promise.reject(new Error('app fechado'));
  return mainWin.webContents.executeJavaScript(js, true);
}
function responder(res, code, body, tipo = 'application/json; charset=utf-8') {
  res.writeHead(code, { 'Content-Type': tipo, 'Cache-Control': 'no-store' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}
function iniciarServidor(token) {
  return new Promise((resolve, reject) => {
    if (server) { serverToken = token; return resolve(); }
    serverToken = token;
    server = http.createServer((req, res) => {
      const u = new URL(req.url, 'http://x');
      const ok = u.searchParams.get('k') === serverToken;
      if (u.pathname === '/' || u.pathname === '/m') {
        if (!ok) return responder(res, 403, 'Acesso negado: leia o QR code de novo em Configurações.', 'text/plain; charset=utf-8');
        return responder(res, 200, fs.readFileSync(path.join(__dirname, 'mobile.html')), 'text/html; charset=utf-8');
      }
      if (!ok) return responder(res, 403, { ok: false, erro: 'chave inválida' });
      if (u.pathname === '/api/logo' && req.method === 'GET') {
        return chamarRenderer('logoParaRelatorio()').then((r) => responder(res, 200, { logo: r || '' })).catch((e) => responder(res, 500, { ok: false, erro: e.message }));
      }
      if (u.pathname === '/api/estado' && req.method === 'GET') {
        return chamarRenderer('remoteEstado()').then((r) => responder(res, 200, r)).catch((e) => responder(res, 500, { ok: false, erro: e.message }));
      }
      if (u.pathname === '/api/add' && req.method === 'POST') {
        let body = '';
        req.on('data', (c) => { body += c; if (body.length > 1e5) req.destroy(); });
        req.on('end', () => {
          let obj; try { obj = JSON.parse(body); } catch (_) { return responder(res, 400, { ok: false, erro: 'json inválido' }); }
          chamarRenderer(`remoteAdd(${JSON.stringify(obj)})`).then((r) => responder(res, 200, r)).catch((e) => responder(res, 500, { ok: false, erro: e.message }));
        });
        return;
      }
      responder(res, 404, { ok: false });
    });
    server.on('error', (e) => { server = null; reject(new Error(e.code === 'EADDRINUSE' ? `a porta ${PORTA} já está em uso` : e.message)); });
    server.listen(PORTA, '0.0.0.0', () => resolve());
  });
}
ipcMain.handle('celular:start', async (_e, { token }) => {
  await iniciarServidor(token);
  const ips = ipsLocais();
  return { urls: (ips.length ? ips : ['localhost']).map((ip) => `http://${ip}:${PORTA}/?k=${token}`) };
});
ipcMain.handle('celular:stop', () => new Promise((resolve) => { if (!server) return resolve(true); server.close(() => resolve(true)); server = null; }));

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { if (server) server.close(); if (process.platform !== 'darwin') app.quit(); });
