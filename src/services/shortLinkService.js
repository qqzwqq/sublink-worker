import { generateWebPath } from '../utils.js';
import { MissingDependencyError } from './errors.js';

export class ShortLinkService {
    constructor(kv, options = {}) {
        this.kv = kv;
        this.options = options;
    }

    ensureKv() {
        if (!this.kv) {
            throw new MissingDependencyError('Short link service requires a KV store');
        }
        return this.kv;
    }

    getStorageKey(shortCode, namespace = 'default') {
        return `short:${namespace}:${shortCode}`;
    }

    async createShortLink(queryString, providedCode, namespace = 'default') {
        const kv = this.ensureKv();
        const shortCode = providedCode || generateWebPath();
        const ttl = this.options.shortLinkTtlSeconds;
        const putOptions = ttl ? { expirationTtl: ttl } : undefined;
        await kv.put(this.getStorageKey(shortCode, namespace), queryString, putOptions);
        return shortCode;
    }

    async resolveShortCode(code, namespace = 'default') {
        const kv = this.ensureKv();
        // Namespaced entries prevent /clash, /singbox, /surge and /xray
        // from overwriting one another when they share the same visible code.
        const namespacedValue = await kv.get(this.getStorageKey(code, namespace));
        if (namespacedValue !== null && namespacedValue !== undefined) {
            return namespacedValue;
        }
        // Backward compatibility for short links created before namespacing.
        return kv.get(code);
    }
}
