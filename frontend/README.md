# React + TypeScript + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Babel](https://babeljs.io/) (or [oxc](https://oxc.rs) when used in [rolldown-vite](https://vite.dev/guide/rolldown)) for Fast Refresh
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/) for Fast Refresh

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend updating the configuration to enable type-aware lint rules:

```js
export default defineConfig([
  globalIgnores(["dist"]),
  {
    files: ["**/*.{ts,tsx}"],
    extends: [
      // Other configs...

      // Remove tseslint.configs.recommended and replace with this
      tseslint.configs.recommendedTypeChecked,
      // Alternatively, use this for stricter rules
      tseslint.configs.strictTypeChecked,
      // Optionally, add this for stylistic rules
      tseslint.configs.stylisticTypeChecked,

      // Other configs...
    ],
    languageOptions: {
      parserOptions: {
        project: ["./tsconfig.node.json", "./tsconfig.app.json"],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
]);
```

You can also install [eslint-plugin-react-x](https://github.com/Rel1cx/eslint-react/tree/main/packages/plugins/eslint-plugin-react-x) and [eslint-plugin-react-dom](https://github.com/Rel1cx/eslint-react/tree/main/packages/plugins/eslint-plugin-react-dom) for React-specific lint rules:

```js
// eslint.config.js
import reactX from "eslint-plugin-react-x";
import reactDom from "eslint-plugin-react-dom";

export default defineConfig([
  globalIgnores(["dist"]),
  {
    files: ["**/*.{ts,tsx}"],
    extends: [
      // Other configs...
      // Enable lint rules for React
      reactX.configs["recommended-typescript"],
      // Enable lint rules for React DOM
      reactDom.configs.recommended,
    ],
    languageOptions: {
      parserOptions: {
        project: ["./tsconfig.node.json", "./tsconfig.app.json"],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
]);
```

## RabbitMQ learning frontend

This frontend is a minimal WebSocket publisher/consumer UI you can use to learn about messaging flows when paired with a small backend or a broker bridge.

How to use:

- Install dependencies and start the dev server in the `frontend` folder:

```bash
pnpm install
pnpm dev
```

- Open the app (usually at http://localhost:5173).

- The UI lets you enter a WebSocket URL and connect. It sends and receives plain text messages over the WebSocket.

Notes about RabbitMQ:

- RabbitMQ does not expose a raw WebSocket endpoint for application messages by default. Common approaches to test with RabbitMQ:
  - Run a tiny backend service that connects to RabbitMQ (AMQP) and exposes a WebSocket endpoint for browsers. The backend subscribes to a queue and forwards messages to connected WS clients, and accepts messages from WS clients and publishes them to RabbitMQ. This is the most flexible approach.
  - Enable the Web-STOMP plugin in RabbitMQ (plugin: rabbitmq_web_stomp). That exposes a STOMP-over-WebSocket endpoint (e.g. `ws://localhost:15674/ws`). In that case the browser must speak the STOMP protocol (this frontend uses plain WebSocket text, so you'd either adapt it to STOMP or use a small wrapper backend).

If you want, I can:

- Add a tiny example backend (Node/Express) that bridges a RabbitMQ queue to WebSocket so this frontend works out-of-the-box.
- Or adapt the frontend to use STOMP (and add the necessary client lib) so it can connect directly to RabbitMQ's Web-STOMP.

These are low-risk next steps — tell me which you prefer and I'll implement it.
