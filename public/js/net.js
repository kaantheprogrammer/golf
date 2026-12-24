// Kendiliğinden yeniden bağlanan WebSocket.
export class Link {
  /** @param hello bağlanınca gönderilecek mesajı döndürür */
  constructor({ hello, onMessage, onStatus }) {
    Object.assign(this, { hello, onMessage, onStatus });
    this.tries = 0;
    this.closed = false;
    this.connect();
    // Ücretsiz barındırmalar 15 dk trafik olmayınca uyur; açık sayfa odayı ayakta tutar.
    setInterval(() => this.send({ t: 'ping' }), 240e3);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && !this.closed && this.ws.readyState > 1) { clearTimeout(this.timer); this.connect(); }
    });
  }

  connect() {
    const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
    this.ws = ws;
    ws.onopen = () => { this.tries = 0; this.onStatus?.(true); this.send(this.hello()); };
    ws.onmessage = (e) => this.onMessage(JSON.parse(e.data));
    ws.onclose = () => {
      if (this.closed || ws !== this.ws) return;
      this.onStatus?.(false);
      this.timer = setTimeout(() => this.connect(), Math.min(5000, 400 * 2 ** this.tries++));
    };
  }

  send(msg) { if (this.ws.readyState === 1) this.ws.send(JSON.stringify(msg)); }
  close() { this.closed = true; clearTimeout(this.timer); this.ws.close(); }
}
