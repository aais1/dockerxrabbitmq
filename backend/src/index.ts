import express from "express";
import dotenv from "dotenv";
import * as amqp from "amqplib";
import cors from "cors";

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

// Environment configuration with sensible defaults for local learning
const RABBITMQ_URL =
  process.env.RABBITMQ_URL || "amqp://usera:password@rabbitmq:5672";
const RABBITMQ_QUEUE = process.env.RABBITMQ_QUEUE || "learn_queue";
const PORT = Number(process.env.PORT) || 3000;

// In-memory store of the last N messages consumed for quick viewing
type StoredMessage = { id: string; content: string; ts: number };
const consumedMessages: StoredMessage[] = [];
const MAX_STORED = 100;

let connection: any = null;
let channel: any = null;
let connecting = false;

async function connectRabbit() {
  if (connecting) return;
  connecting = true;
  try {
    const conn = await amqp.connect(RABBITMQ_URL);
    connection = conn;
    conn.on("error", (err: unknown) => {
      console.error("RabbitMQ connection error", err);
    });
    conn.on("close", () => {
      console.warn("RabbitMQ connection closed. Reconnecting in 5s...");
      channel = null;
      setTimeout(connectRabbit, 5000);
    });

    const ch = await conn.createChannel();
    channel = ch;
    await ch.assertQueue(RABBITMQ_QUEUE, { durable: false });

    await ch.consume(
      RABBITMQ_QUEUE,
      (msg: any | null) => {
        if (!msg) return;
        const content = msg.content.toString();
        consumedMessages.unshift({
          id: `${Date.now()}-${Math.random()}`,
          content,
          ts: Date.now(),
        });
        if (consumedMessages.length > MAX_STORED) consumedMessages.pop();
        console.log("[RabbitMQ] Consumed:", content);
        ch.ack(msg);
      },
      { noAck: false }
    );

    console.log(`RabbitMQ connected. Queue: ${RABBITMQ_QUEUE}`);
  } catch (err) {
    console.error("Failed to connect to RabbitMQ:", err);
    channel = null;
    connection = null;
    setTimeout(connectRabbit, 5000); // retry later
  } finally {
    connecting = false;
  }
}

// Simple root route
app.get("/", (_req, res) => {
  res.send("Backend with RabbitMQ ready. Use /publish and /messages.");
});

// Publish a message to the queue
app.post("/publish", async (req, res) => {
  const { message } = req.body;
  if (typeof message !== "string" || !message.trim()) {
    return res.status(400).json({ error: "'message' (string) required" });
  }
  if (!channel) {
    return res.status(503).json({ error: "RabbitMQ not connected" });
  }
  try {
    channel.sendToQueue(RABBITMQ_QUEUE, Buffer.from(message));
    res.json({ published: true });
  } catch (err) {
    console.error("Publish error", err);
    res.status(500).json({ error: "Publish failed" });
  }
});

// List last consumed messages
app.get("/messages", (_req, res) => {
  res.json(
    consumedMessages.map((m) => ({
      id: m.id,
      content: m.content,
      ts: m.ts,
    }))
  );
});

// Health endpoint
app.get("/health", (_req, res) => {
  res.json({
    rabbitmqConnected: !!channel,
    queue: RABBITMQ_QUEUE,
    storedMessages: consumedMessages.length,
  });
});

// Start server then connect RabbitMQ
app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
  void connectRabbit();
});

// Graceful shutdown
process.on("SIGINT", async () => {
  console.log("Shutting down...");
  try {
    await channel?.close();
    await connection?.close();
  } catch {}
  process.exit(0);
});
