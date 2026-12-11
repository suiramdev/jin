# jin (进)

A Mandarin learning app built around your own course. Traditional characters first.

See the [product doc](docs/product.md) and the [architecture decisions](docs/adr/README.md).

## Run it

Needs Bun 1.4.5, Node 24 and Docker; Xcode for the iOS app.

```bash
bun install
bun run dev
```

This starts Postgres and PowerSync in Docker, the server on http://localhost:3000, the web app on http://localhost:8081 and, with Xcode, the iOS simulator app. See [docs/development.md](docs/development.md).
