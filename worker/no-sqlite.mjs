// Stands in for node:sqlite on Cloudflare, where each workspace uses its own Durable Object storage.
export class DatabaseSync { constructor() { throw new Error('node:sqlite is not available on Cloudflare'); } }
