// Only what the iPhone app does differently from the website. Capacitor puts its bridge on window.
export const isApp = location.protocol === 'capacitor:';
// Capacitor turns pinch zoom off, so any other zoom would leave people stuck. Text size is in Settings.
if (isApp) document.querySelector('meta[name=viewport]').content += ', maximum-scale=1';
const call = (plugin, method, options) => window.Capacitor.nativePromise(plugin, method, options);

export function tapFeedback(kind = 'light') {
  if (!isApp) return;
  const sent = kind === 'success' ? call('Haptics', 'notification', { type: 'SUCCESS' }) : call('Haptics', 'impact', { style: 'LIGHT' });
  sent.catch(() => {}); // a missing buzz is never worth an error
}

// Web downloads do nothing inside the app, so write the file and open the share sheet.
export async function shareFile(name, text) {
  const { uri } = await call('Filesystem', 'writeFile', { path: name, data: text, directory: 'CACHE', encoding: 'utf8' });
  await call('Share', 'share', { files: [uri] }).catch(error => { if (!/cancel/i.test(error?.message)) throw error; });
}
