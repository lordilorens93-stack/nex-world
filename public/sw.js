self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : 'Новое сообщение' };
  }

  const options = {
    body: data.body || 'У вас новое сообщение',
    tag: data.tag || 'nex-world-message',
    data: { url: data.url || '/' },
    renotify: true,
    vibrate: [200, 100, 200, 100, 300],
    silent: false
  };

  event.waitUntil(
    self.registration.showNotification(data.title || 'NEX WORLD', options)
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = event.notification.data?.url || '/';

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true })
      .then((windows) => {
        for (const client of windows) {
          if ('focus' in client) {
            client.navigate(url);
            return client.focus();
          }
        }
        return clients.openWindow(url);
      })
  );
});
