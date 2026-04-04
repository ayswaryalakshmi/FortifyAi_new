import { getRedisClient } from "@/lib/redis";

type CacheEnvelope<T> = {
	value: T;
	expiresAt: number;
};

type GlobalCacheState = {
	uploadsDataCache?: Map<string, CacheEnvelope<unknown>>;
	uploadsVersionCache?: Map<string, string>;
};

const globalCacheState = globalThis as typeof globalThis & GlobalCacheState;

const dataCache =
	globalCacheState.uploadsDataCache ??
	(globalCacheState.uploadsDataCache = new Map());

const versionCache =
	globalCacheState.uploadsVersionCache ??
	(globalCacheState.uploadsVersionCache = new Map());

async function safeRedisGet(key: string) {
	try {
		const redis = await getRedisClient();
		if (!redis) return null;
		return await redis.get(key);
	} catch {
		return null;
	}
}

async function safeRedisSet(key: string, value: string) {
	try {
		const redis = await getRedisClient();
		if (!redis) return;
		await redis.set(key, value);
	} catch {
		// Fall back to in-memory cache only when Redis is unavailable.
	}
}

async function safeRedisSetEx(key: string, ttlSeconds: number, value: string) {
	try {
		const redis = await getRedisClient();
		if (!redis) return;
		await redis.setEx(key, ttlSeconds, value);
	} catch {
		// Fall back to in-memory cache only when Redis is unavailable.
	}
}

async function getUserUploadsVersion(userId: string) {
	const cachedVersion = versionCache.get(userId);
	if (cachedVersion) return cachedVersion;

	const versionKey = `uploads:version:${userId}`;
	const redisVersion = await safeRedisGet(versionKey);

	const version = redisVersion || "1";
	versionCache.set(userId, version);

	if (!redisVersion) {
		await safeRedisSet(versionKey, version);
	}

	return version;
}

export async function withUploadsCache<T>({
	userId,
	kind,
	key,
	ttlSeconds,
	loader,
}: {
	userId: string;
	kind: "list" | "stats";
	key: string;
	ttlSeconds: number;
	loader: () => Promise<T>;
}) {
	const version = await getUserUploadsVersion(userId);
	const cacheKey = `uploads:${kind}:${userId}:${version}:${key}`;
	const now = Date.now();

	const memoryEntry = dataCache.get(cacheKey) as CacheEnvelope<T> | undefined;
	if (memoryEntry && memoryEntry.expiresAt > now) {
		return memoryEntry.value;
	}

	const redisEntry = await safeRedisGet(cacheKey);
	if (redisEntry) {
		const parsed = JSON.parse(redisEntry) as CacheEnvelope<T>;
		if (parsed.expiresAt > now) {
			dataCache.set(cacheKey, parsed as CacheEnvelope<unknown>);
			return parsed.value;
		}
	}

	const value = await loader();
	const envelope: CacheEnvelope<T> = {
		value,
		expiresAt: now + ttlSeconds * 1000,
	};

	dataCache.set(cacheKey, envelope as CacheEnvelope<unknown>);
	await safeRedisSetEx(cacheKey, ttlSeconds, JSON.stringify(envelope));

	return value;
}

export async function invalidateUploadsCache(userId: string) {
	const nextVersion = Date.now().toString();
	versionCache.set(userId, nextVersion);
	await safeRedisSet(`uploads:version:${userId}`, nextVersion);
}
