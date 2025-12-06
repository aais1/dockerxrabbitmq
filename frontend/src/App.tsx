import { useEffect, useRef, useState } from "react";
import "./App.css";

type Message = {
  id: string;
  direction: "in" | "out" | "info" | "error";
  text: string;
  time: string;
};

function App() {
  const [transport, setTransport] = useState<"http" | "ws">(
    (localStorage.getItem("transport") as "http" | "ws") || "http"
  );

  const [wsUrl, setWsUrl] = useState<string>(
    localStorage.getItem("wsUrl") || "ws://localhost:3000"
  );

  const [httpUrl, setHttpUrl] = useState<string>(
    localStorage.getItem("httpUrl") || "http://localhost:3000"
  );
  const [connected, setConnected] = useState(false);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    localStorage.setItem("wsUrl", wsUrl);
    localStorage.setItem("httpUrl", httpUrl);
    localStorage.setItem("transport", transport);
  }, [wsUrl]);

  useEffect(() => {
    localStorage.setItem("httpUrl", httpUrl);
  }, [httpUrl]);

  useEffect(() => {
    localStorage.setItem("transport", transport);
  }, [transport]);

  useEffect(() => {
    // cleanup on unmount
    return () => {
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, []);

  const addMessage = (m: Message) => {
    setMessages((s) => [m, ...s].slice(0, 200)); // keep recent 200
  };

  const connect = () => {
    if (transport === "ws") {
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }

      try {
        const ws = new WebSocket(wsUrl);
        wsRef.current = ws;

        ws.onopen = () => {
          setConnected(true);
          addMessage({
            id: String(Date.now()),
            direction: "info",
            text: `Connected to ${wsUrl}`,
            time: new Date().toLocaleTimeString(),
          });
        };

        ws.onmessage = (ev) => {
          const text = typeof ev.data === "string" ? ev.data : "[binary]";
          addMessage({
            id: String(Date.now()),
            direction: "in",
            text,
            time: new Date().toLocaleTimeString(),
          });
        };

        ws.onclose = () => {
          setConnected(false);
          addMessage({
            id: String(Date.now()),
            direction: "info",
            text: `Disconnected`,
            time: new Date().toLocaleTimeString(),
          });
          wsRef.current = null;
        };

        ws.onerror = (err) => {
          addMessage({
            id: String(Date.now()),
            direction: "error",
            text: "WebSocket error (see console)",
            time: new Date().toLocaleTimeString(),
          });
          // eslint-disable-next-line no-console
          console.error("WebSocket error", err);
        };
      } catch (err) {
        addMessage({
          id: String(Date.now()),
          direction: "error",
          text: `Connect failed: ${String(err)}`,
          time: new Date().toLocaleTimeString(),
        });
      }
    } else {
      // HTTP transport: verify backend health and start polling messages
      const base = httpUrl.replace(/\/$/, "");
      fetch(`${base}/health`)
        .then(async (r) => {
          if (!r.ok) throw new Error(`health check failed: ${r.status}`);
          setConnected(true);
          addMessage({
            id: String(Date.now()),
            direction: "info",
            text: `Connected to ${base} (HTTP)`,
            time: new Date().toLocaleTimeString(),
          });
        })
        .catch((err) => {
          addMessage({
            id: String(Date.now()),
            direction: "error",
            text: `Connect failed: ${String(err)}`,
            time: new Date().toLocaleTimeString(),
          });
        });
    }
  };

  const disconnect = () => {
    if (transport === "ws") {
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    }
    setConnected(false);
  };

  const send = () => {
    if (transport === "ws") {
      if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
        addMessage({
          id: String(Date.now()),
          direction: "error",
          text: "WebSocket is not open",
          time: new Date().toLocaleTimeString(),
        });
        return;
      }
      try {
        wsRef.current.send(input);
        addMessage({
          id: String(Date.now()),
          direction: "out",
          text: input,
          time: new Date().toLocaleTimeString(),
        });
        setInput("");
      } catch (err) {
        addMessage({
          id: String(Date.now()),
          direction: "error",
          text: `Send failed: ${String(err)}`,
          time: new Date().toLocaleTimeString(),
        });
      }
    } else {
      // HTTP publish
      const base = httpUrl.replace(/\/$/, "");
      fetch(`${base}/publish`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: input }),
      })
        .then(async (r) => {
          if (!r.ok) throw new Error(`Publish failed: ${r.status}`);
          addMessage({
            id: String(Date.now()),
            direction: "out",
            text: input,
            time: new Date().toLocaleTimeString(),
          });
          setInput("");
        })
        .catch((err) => {
          addMessage({
            id: String(Date.now()),
            direction: "error",
            text: `HTTP publish failed: ${String(err)}`,
            time: new Date().toLocaleTimeString(),
          });
        });
    }
  };

  const clear = () => setMessages([]);

  // Poll backend /messages when using HTTP transport and connected
  useEffect(() => {
    if (transport !== "http" || !connected) return;
    let mounted = true;
    const base = httpUrl.replace(/\/$/, "");
    const run = async () => {
      try {
        const r = await fetch(`${base}/messages`);
        if (!r.ok) throw new Error(`fetch failed: ${r.status}`);
        const data = await r.json();
        if (!mounted) return;
        // data is expected to be an array of { id, content, ts }
        const mapped: Message[] = (data || []).map((m: any) => ({
          id: m.id ?? String(m.ts ?? Math.random()),
          direction: "in",
          text: m.content ?? String(m),
          time: new Date(m.ts ?? Date.now()).toLocaleTimeString(),
        }));
        setMessages(mapped);
      } catch (err) {
        // ignore transient errors but log
        // eslint-disable-next-line no-console
        console.debug("poll error", err);
      }
    };
    run();
    const id = setInterval(run, 2000);
    return () => {
      mounted = false;
      clearInterval(id);
    };
  }, [transport, connected, httpUrl]);

  return (
    <div className="app-root">
      <header>
        <h1>RabbitMQ (learning) — Frontend demo</h1>
        <p className="muted">
          A minimal WebSocket publisher/consumer UI. Configure the WS URL to
          point to a backend or broker bridge.
        </p>
      </header>

      <section className="controls">
        <label>
          Transport
          <select
            value={transport}
            onChange={(e) => setTransport(e.target.value as "http" | "ws")}
          >
            <option value="http">HTTP (recommended)</option>
            <option value="ws">WebSocket</option>
          </select>
        </label>

        {transport === "ws" ? (
          <label>
            WebSocket URL
            <input
              value={wsUrl}
              onChange={(e) => setWsUrl(e.target.value)}
              placeholder="ws://localhost:3000"
            />
          </label>
        ) : (
          <label>
            Backend base URL
            <input
              value={httpUrl}
              onChange={(e) => setHttpUrl(e.target.value)}
              placeholder="http://localhost:3000"
            />
          </label>
        )}
        <div className="buttons">
          {!connected ? (
            <button onClick={connect}>Connect</button>
          ) : (
            <button onClick={disconnect}>Disconnect</button>
          )}
          <button onClick={clear}>Clear Messages</button>
        </div>
      </section>

      <section className="publisher">
        <label>
          Message
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Type a message (plain text or JSON)"
          />
        </label>
        <div className="buttons">
          <button onClick={send} disabled={!connected || input.trim() === ""}>
            Send
          </button>
        </div>
      </section>

      <section className="messages">
        <h2>Messages (newest first)</h2>
        {messages.length === 0 && <p className="muted">No messages yet.</p>}
        <ul>
          {messages.map((m) => (
            <li key={m.id} className={`msg ${m.direction}`}>
              <div className="meta">
                [{m.time}] {m.direction}
              </div>
              <pre className="text">{m.text}</pre>
            </li>
          ))}
        </ul>
      </section>

      <footer className="muted small">
        Tip: To learn RabbitMQ with this UI you'll typically run a small backend
        that bridges RabbitMQ to a WebSocket endpoint (or enable Web-STOMP on
        the broker). See README for notes.
      </footer>
    </div>
  );
}

export default App;
